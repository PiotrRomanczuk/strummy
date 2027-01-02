/**
 * createShadowUser and the invite scope (PR #1344) under real sessions
 * (`actAs`) on the dev stack. The actions write with the service role, so
 * their own checks are the access control; rows are read back with the
 * service role. Only the e-mail send and the auth-event log are faked.
 *
 * @see lib/services/shadow-profile.ts
 * @see lib/auth/invite-scope.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';

import { mayInviteProfile, INVITE_OUT_OF_SCOPE } from '@/lib/auth/invite-scope';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  createShadowProfileFor,
  SHADOW_ADDRESS_TAKEN,
  SHADOW_LINK_FAILED,
} from '@/lib/services/shadow-profile';
import type { Database } from '@/types/database.types';
import { SHADOW_NOT_YOURS } from '@/lib/auth/shadow-rpc-errors';
import { createShadowUser, deleteShadowUser, inviteShadowUser, sendUserInvite } from './actions';

const mockDispatchInvite = jest.fn();
jest.mock('@/lib/auth/invite-delivery', () => ({
  ...jest.requireActual('@/lib/auth/invite-delivery'),
  dispatchInvite: (...args: unknown[]) => mockDispatchInvite(...args),
}));
// The logger writes auth_events rows; a test run leaves none behind.
jest.mock('@/lib/auth/auth-event-logger', () => ({
  ...jest.requireActual('@/lib/auth/auth-event-logger'),
  logInviteSent: jest.fn(),
  logInviteFailed: jest.fn(),
  logShadowUserCreated: jest.fn(),
}));

type Client = SupabaseClient<Database>;
const RUN = `rls-shadow-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const PROFILE_COLUMNS =
  'id, user_id, email, invite_email, full_name, is_shadow, is_student, is_teacher, is_admin, is_parent';

describeIfRls('shadow students and invite scope on the real database', () => {
  let fx: TwoTeacherFixture;
  const createdProfileIds: string[] = [];
  const accountIds: string[] = [];

  const profilesWithEmail = async (address: string) => {
    const { data, error } = await fx.service
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('email', address);
    if (error) throw new Error(error.message);
    return data ?? [];
  };

  /** Collects every profile holding `address`, so afterAll deletes it even if an assertion failed. */
  const collect = async (address: string) => {
    const rows = await profilesWithEmail(address);
    for (const row of rows) {
      if (!createdProfileIds.includes(row.id)) createdProfileIds.push(row.id);
    }
    return rows;
  };

  const activeLink = async (teacherId: string, studentId: string) => {
    const { data } = await fx.service
      .from('teacher_student_links')
      .select('id')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .is('ended_at', null);
    return (data ?? []).length === 1;
  };

  /** A shadow student created by teacher A through the action. */
  const shadowOfTeacherA = async (label: string) => {
    const address = `${RUN}-${label}@${RLS_EMAIL_DOMAIN}`;
    await actAs(fx.teacherA);
    try {
      return { address, result: await createShadowUser(address) };
    } finally {
      await collect(address);
    }
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Seeded accounts are demo accounts; the action gate refuses them on writes.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  beforeEach(() => {
    mockDispatchInvite.mockResolvedValue(null);
  });

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (createdProfileIds.length > 0) {
      const links = await fx.service
        .from('teacher_student_links')
        .delete()
        .in('student_id', createdProfileIds);
      if (links.error) failures.push(`links: ${links.error.message}`);
      const profiles = await fx.service.from('profiles').delete().in('id', createdProfileIds);
      if (profiles.error) failures.push(`profiles: ${profiles.error.message}`);
    }
    for (const id of accountIds) {
      const { error } = await fx.service.auth.admin.deleteUser(id);
      if (error) failures.push(`account ${id}: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('teacher A creates a shadow student for a new address, linked to teacher A', async () => {
    const { address, result } = await shadowOfTeacherA('new');

    expect(result).toEqual({ success: true, userId: expect.any(String) });
    const rows = await profilesWithEmail(address);
    expect(rows).toEqual([
      expect.objectContaining({
        id: result.userId,
        user_id: null,
        is_shadow: true,
        is_student: true,
        is_teacher: false,
        is_admin: false,
        invite_email: address,
      }),
    ]);
    expect(await activeLink(fx.teacherA.id, result.userId)).toBe(true);
    expect(await activeLink(fx.teacherB.id, result.userId)).toBe(false);
  });

  it("refuses an address another profile holds and leaves that profile's row unchanged", async () => {
    const taken = fx.studentB1.email;
    const before = await profilesWithEmail(taken);
    expect(before).toHaveLength(1);

    await actAs(fx.teacherA);
    await expect(createShadowUser(taken)).rejects.toThrow(SHADOW_ADDRESS_TAKEN);
    // Written differently, the same address is still taken.
    await expect(createShadowUser(`  ${taken.toUpperCase()} `)).rejects.toThrow(
      SHADOW_ADDRESS_TAKEN
    );

    expect(await profilesWithEmail(taken)).toEqual(before);
    expect(await activeLink(fx.teacherA.id, fx.studentB1.id)).toBe(false);
  });

  it('rolls back the new profile when it cannot be linked to its teacher', async () => {
    const address = `${RUN}-nolink@${RLS_EMAIL_DOMAIN}`;
    const missingTeacher = { profileId: crypto.randomUUID(), isTeacher: true };

    await expect(
      createShadowProfileFor(fx.service as unknown as Client, missingTeacher, address)
    ).rejects.toThrow(SHADOW_LINK_FAILED);
    await collect(address);

    expect(await profilesWithEmail(address)).toEqual([]);
  });

  it("mayInviteProfile: teacher A may invite own student, not teacher B's", async () => {
    const service = fx.service as unknown as Client;
    const teacherA = fx.teacherA.client as unknown as Client;
    const actorA = { profileId: fx.teacherA.id, isAdmin: false };

    await expect(mayInviteProfile(teacherA, service, actorA, fx.studentA1.id)).resolves.toBe(true);
    await expect(mayInviteProfile(teacherA, service, actorA, fx.studentB1.id)).resolves.toBe(false);
    // Another teacher is not a student of A either.
    await expect(mayInviteProfile(teacherA, service, actorA, fx.teacherB.id)).resolves.toBe(false);
  });

  // One answer for both: a refusal does not tell whether the profile exists.
  it.each([
    ["teacher B's student", () => fx.studentB1.id],
    ['a profile that does not exist', () => crypto.randomUUID()],
  ])('teacher A cannot invite %s: the same refusal, and nothing is sent', async (_who, target) => {
    const id = target();
    const refusal = new Error(INVITE_OUT_OF_SCOPE);
    await actAs(fx.teacherA);

    await expect(sendUserInvite(id)).rejects.toThrow(refusal);
    await expect(inviteShadowUser(id, `${RUN}-out-of-scope@${RLS_EMAIL_DOMAIN}`)).rejects.toThrow(
      refusal
    );
    expect(mockDispatchInvite).not.toHaveBeenCalled();
  });

  it('sendUserInvite: teacher A invites own shadow student; teacher B cannot', async () => {
    const { address, result } = await shadowOfTeacherA('invite');

    await actAs(fx.teacherB);
    await expect(sendUserInvite(result.userId)).rejects.toThrow(INVITE_OUT_OF_SCOPE);
    expect(mockDispatchInvite).not.toHaveBeenCalled();

    await actAs(fx.teacherA);
    await expect(sendUserInvite(result.userId)).resolves.toEqual({
      success: true,
      delivery: 'invite',
    });
    expect(mockDispatchInvite).toHaveBeenCalledTimes(1);
    expect(mockDispatchInvite).toHaveBeenCalledWith(address, 'invite', expect.any(String), {
      inviter_name: expect.stringContaining('RLS teacher'),
      password_pending: true,
    });
  });

  it("sendUserInvite: only the student's own teacher invites the student's parent", async () => {
    const parent = await createRlsUser(fx.service, 'student', `parent-${RUN}`, {
      is_student: false,
      is_parent: true,
      is_development: false,
    });
    accountIds.push(parent.userId);
    const withoutStudents = await createRlsUser(fx.service, 'teacher', `no-students-${RUN}`, {
      is_development: false,
    });
    accountIds.push(withoutStudents.userId);
    mockDispatchInvite.mockClear();

    // Teacher A has a student, but nobody has linked this parent yet.
    await actAs(fx.teacherA);
    await expect(sendUserInvite(parent.id)).rejects.toThrow(INVITE_OUT_OF_SCOPE);
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });

    for (const other of [fx.teacherB, withoutStudents]) {
      await actAs(other);
      await expect(sendUserInvite(parent.id)).rejects.toThrow(INVITE_OUT_OF_SCOPE);
    }
    expect(mockDispatchInvite).not.toHaveBeenCalled();

    await actAs(fx.teacherA);
    await expect(sendUserInvite(parent.id)).resolves.toMatchObject({ success: true });
    expect(mockDispatchInvite.mock.calls.map(([address]) => address)).toEqual([parent.email]);
  });

  // #3730: the invite e-mail used to be saved by a plain UPDATE that RLS
  // turned into a 0-row no-op for a teacher.
  it('inviteShadowUser: teacher A saves a new invite e-mail on own shadow; teacher B cannot', async () => {
    const { result } = await shadowOfTeacherA('reinvite');
    const newAddress = `${RUN}-reinvite-new@${RLS_EMAIL_DOMAIN}`;

    await actAs(fx.teacherB);
    await expect(inviteShadowUser(result.userId, newAddress)).rejects.toThrow(INVITE_OUT_OF_SCOPE);

    await actAs(fx.teacherA);
    await expect(inviteShadowUser(result.userId, newAddress)).resolves.toEqual(
      expect.objectContaining({ success: true })
    );
    const { data } = await fx.service
      .from('profiles')
      .select('invite_email')
      .eq('id', result.userId)
      .single();
    expect(data?.invite_email).toBe(newAddress);
  });

  const inviteEmailOf = async (profileId: string) => {
    const { data, error } = await fx.service
      .from('profiles')
      .select('invite_email')
      .eq('id', profileId)
      .single();
    if (error) throw new Error(error.message);
    return data.invite_email;
  };

  // GoTrue refuses an address that has an account; the card used to be saved
  // with it first, and stayed impossible to claim.
  it("inviteShadowUser: refuses an address somebody holds and keeps the card's own", async () => {
    const card = await shadowOfTeacherA('dead-end');
    const other = await shadowOfTeacherA('waiting');
    const account = fx.studentB1.email;
    mockDispatchInvite.mockClear();

    for (const taken of [account, ` ${account.toUpperCase()} `, other.address]) {
      const answer = await inviteShadowUser(card.result.userId, taken);
      expect(answer).toEqual({ success: false, error: 'addressTaken' });
    }
    expect(await inviteEmailOf(card.result.userId)).toBe(card.address);
    expect(await inviteEmailOf(other.result.userId)).toBe(other.address);
    expect(mockDispatchInvite).not.toHaveBeenCalled();

    // The address on the card itself is not "taken".
    await expect(inviteShadowUser(card.result.userId, card.address)).resolves.toMatchObject({
      success: true,
    });
  });

  it('inviteShadowUser: two students invited at one new address at once: one gets it', async () => {
    const cards = [await shadowOfTeacherA('twin-1'), await shadowOfTeacherA('twin-2')];
    const shared = `${RUN}-twin-shared@${RLS_EMAIL_DOMAIN}`;
    mockDispatchInvite.mockClear();

    const answers = await Promise.all(
      cards.map((card) => inviteShadowUser(card.result.userId, shared))
    );

    const refused = answers.findIndex((answer) => !answer.success);
    expect(answers[refused]).toEqual({ success: false, error: 'addressTaken' });
    expect(answers[1 - refused]).toMatchObject({ success: true });
    expect(await inviteEmailOf(cards[refused]!.result.userId)).toBe(cards[refused]!.address);
    expect(await inviteEmailOf(cards[1 - refused]!.result.userId)).toBe(shared);
    expect(mockDispatchInvite).toHaveBeenCalledTimes(1);
  });

  // #3731: "Delete profile" used to report success while RLS kept the row.
  it('deleteShadowUser: teacher B is refused and the row stays; teacher A deletes it', async () => {
    const { result } = await shadowOfTeacherA('delete');
    const exists = async () => {
      const { data } = await fx.service.from('profiles').select('id').eq('id', result.userId);
      return (data ?? []).length === 1;
    };

    await actAs(fx.teacherB);
    await expect(deleteShadowUser(result.userId)).rejects.toThrow();
    expect(await exists()).toBe(true);

    await actAs(fx.teacherA);
    await expect(deleteShadowUser(result.userId)).resolves.toBeUndefined();
    expect(await exists()).toBe(false);
  });

  it('deleteShadowUser: teacher A cannot delete a shadow student teacher B also teaches', async () => {
    const { result } = await shadowOfTeacherA('shared');
    await fx.service
      .from('teacher_student_links')
      .insert({ teacher_id: fx.teacherB.id, student_id: result.userId, source: 'manual' });

    await actAs(fx.teacherA);
    await expect(deleteShadowUser(result.userId)).rejects.toThrow(SHADOW_NOT_YOURS);
    const { data } = await fx.service.from('profiles').select('id').eq('id', result.userId);
    expect(data).toHaveLength(1);
  });

  it('the RPCs refuse a student and a teacher who does not teach the student', async () => {
    const { result } = await shadowOfTeacherA('rpc');
    const calls = [
      (c: typeof fx.studentA1.client) =>
        c.rpc('teacher_set_shadow_invite_email', {
          p_student_id: result.userId,
          p_email: `${RUN}-rpc-x@${RLS_EMAIL_DOMAIN}`,
        }),
      (c: typeof fx.studentA1.client) =>
        c.rpc('teacher_delete_shadow_student', { p_student_id: result.userId }),
    ];
    for (const call of calls) {
      for (const caller of [fx.studentA1, fx.teacherB]) {
        const { error } = await call(caller.client);
        expect(error?.message).toMatch(/not your student/);
      }
    }
    const { data } = await fx.service
      .from('profiles')
      .select('id, invite_email')
      .eq('id', result.userId);
    expect(data).toEqual([expect.objectContaining({ id: result.userId })]);
    expect(data?.[0]?.invite_email).not.toContain('rpc-x');
  });
});
