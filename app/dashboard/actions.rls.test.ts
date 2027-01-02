/**
 * The dashboard user actions under real sessions (`actAs`), on the dev stack.
 * Each of them writes through the admin client, so the action gate and the
 * invite scope are the only checks between a caller and the write: anonymous
 * callers, students and another teacher are refused, and nothing is written.
 *
 * The mocked suites in app/actions/__tests__/dashboard-actions*.test.ts cover
 * the branches; this one shows the real session and profile lookup.
 *
 * @see app/dashboard/actions.ts
 * @see lib/auth/action-auth.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';

import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { RLS_EMAIL_DOMAIN } from '@/lib/testing/rls/run-marker';
import {
  createShadowUser,
  deleteShadowUser,
  deleteUser,
  inviteShadowUser,
  inviteUser,
  sendUserInvite,
} from './actions';

// Only the two sends are faked, the invite to a new address included: there the auth server makes
// the account as well. A call that is no longer refused mails nobody.
const mockDispatchInvite = jest.fn();
jest.mock('@/lib/auth/invite-delivery', () => ({
  ...jest.requireActual('@/lib/auth/invite-delivery'),
  dispatchInvite: (...args: unknown[]) => mockDispatchInvite(...args),
}));
const mockInviteAccount = jest.fn(async () => ({
  accountId: null,
  error: { message: 'no mail from a test' },
}));
jest.mock('@/lib/auth/accounts', () => ({
  ...jest.requireActual('@/lib/auth/accounts'),
  inviteAccount: () => mockInviteAccount(),
}));

describeIfRls('dashboard user actions — the action gate, on the real database', () => {
  let fx: TwoTeacherFixture;
  let shadowId: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const shadowEmail = `rls-dash-shadow-${token}@${RLS_EMAIL_DOMAIN}`;
  const strangerEmail = `rls-dash-invite-${token}@${RLS_EMAIL_DOMAIN}`;

  const adminAccountIds: string[] = [];
  const createAdmin = async (label: string) => {
    const created = await createRlsUser(fx.service, 'admin', `${label}-${token}`, {
      is_development: false,
    });
    adminAccountIds.push(created.userId);
    return created;
  };

  const profileRow = async (id: string) => {
    const { data } = await fx.service
      .from('profiles')
      .select('is_active, invite_email')
      .eq('id', id)
      .single();
    return data as { is_active: boolean | null; invite_email: string | null };
  };
  const profilesWith = async (email: string) => {
    const { count } = await fx.service
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .or(`email.eq.${email},invite_email.eq.${email}`);
    return count;
  };
  const expectNoMail = () => {
    expect(mockDispatchInvite).not.toHaveBeenCalled();
    expect(mockInviteAccount).not.toHaveBeenCalled();
  };
  /** The audit line is written without await; wait for it so cleanup finds it. */
  const auditLine = async (email: string) => {
    for (let tries = 0; tries < 20; tries++) {
      const { count } = await fx.service
        .from('auth_events')
        .select('id', { count: 'exact', head: true })
        .eq('user_email', email);
      if (count) return count;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return 0;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Seeded accounts are demo accounts; the gate refuses them on writes.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    // Teacher A's own shadow student, made through the action itself: the
    // refusals below are not blanket.
    await actAs(fx.teacherA);
    shadowId = (await createShadowUser(shadowEmail)).userId;
    expect(await auditLine(shadowEmail)).toBe(1);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failed: string[] = [];
    // The profile goes with its account.
    for (const id of adminAccountIds) {
      const { error } = await fx.service.auth.admin.deleteUser(id);
      if (error) failed.push(`account ${id}: ${error.message}`);
    }
    const addresses = [shadowEmail, strangerEmail];
    const events = await fx.service.from('auth_events').delete().in('user_email', addresses);
    if (events.error) failed.push(`auth_events: ${events.error.message}`);
    // The shadow, and any profile a call that was not refused made for the free address.
    for (const column of ['email', 'invite_email']) {
      const { error } = await fx.service.from('profiles').delete().in(column, addresses);
      if (error) failed.push(`profiles by ${column}: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failed.push(error.message));
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  beforeEach(() => mockDispatchInvite.mockClear());

  it('refuses an anonymous caller on every writing action', async () => {
    actAsAnonymous();
    const auth = 'Unauthorized: Authentication required';
    await expect(createShadowUser(strangerEmail)).rejects.toThrow('Unauthorized');
    await expect(inviteUser(strangerEmail, 'X', 'admin')).rejects.toThrow(auth);
    await expect(sendUserInvite(shadowId)).rejects.toThrow(auth);
    await expect(inviteShadowUser(shadowId, strangerEmail)).rejects.toThrow(auth);
    await expect(deleteUser(fx.studentA1.id)).rejects.toThrow('Unauthorized');
    expect(await profilesWith(strangerEmail)).toBe(0);
    expect(await profileRow(fx.studentA1.id)).toEqual(expect.objectContaining({ is_active: true }));
    expectNoMail();
  });

  it('refuses a student', async () => {
    await actAs(fx.studentA1);
    await expect(sendUserInvite(shadowId)).rejects.toThrow(
      'Only admins and teachers can send invites'
    );
    await expect(createShadowUser(strangerEmail)).rejects.toThrow(
      'Only teachers and admins can create shadow users'
    );
    await expect(inviteShadowUser(shadowId, strangerEmail)).rejects.toThrow(
      'Only admins and teachers can send invites'
    );
    await expect(inviteUser(strangerEmail, 'X', 'admin')).rejects.toThrow(
      'Only admins can invite users'
    );
    await expect(deleteUser(fx.teacherA.id)).rejects.toThrow('Admin access required');
    expect(await profilesWith(strangerEmail)).toBe(0);
    expect(await profileRow(fx.teacherA.id)).toEqual(expect.objectContaining({ is_active: true }));
    expectNoMail();
  });

  it("refuses teacher B on teacher A's student, and nothing changes", async () => {
    await actAs(fx.teacherB);
    const before = await profileRow(shadowId);
    await expect(inviteShadowUser(shadowId, strangerEmail)).rejects.toThrow(
      'You can only invite your own students'
    );
    await expect(sendUserInvite(fx.studentA1.id)).rejects.toThrow(
      'You can only invite your own students'
    );
    await expect(deleteUser(fx.studentA1.id)).rejects.toThrow('Admin access required');
    await expect(inviteUser(strangerEmail, 'X', 'teacher')).rejects.toThrow(
      'Only admins can invite users'
    );
    expect(await profileRow(shadowId)).toEqual(before);
    expect(await profileRow(fx.studentA1.id)).toEqual(expect.objectContaining({ is_active: true }));
    expect(await profilesWith(strangerEmail)).toBe(0);
    expectNoMail();
  });

  // Nobody has signed in to the account yet, so the mail goes out as well.
  it.each([
    ['as stored', (email: string) => email],
    ['typed in mixed case', (email: string) => email.replace('rls-admin', 'RLS-Admin')],
  ])(
    'inviting an existing admin as a teacher keeps the admin role (address %s, #4053)',
    async (_case, typed) => {
      const caller = await createAdmin('caller');
      const person = await createAdmin('invited');
      await actAs(caller);

      await expect(
        inviteUser(typed(person.email), 'Typed Name', 'teacher', '600100200')
      ).resolves.toEqual({ success: true, userId: person.userId, isMailSent: true });

      const { data, error } = await fx.service
        .from('profiles')
        .select('is_admin, is_teacher, is_student, full_name, phone')
        .eq('id', person.id)
        .single();
      expect(error).toBeNull();
      expect(data).toEqual({
        is_admin: true,
        is_teacher: true,
        is_student: false,
        full_name: `RLS admin invited-${token}`,
        phone: '600100200',
      });
      expect(await profilesWith(person.email)).toBe(1);
    },
    60_000
  );

  it('refuses an address whose account has moved to another one, and nothing changes', async () => {
    const caller = await createAdmin('caller');
    const person = await createAdmin('moved');
    const { error: moveError } = await fx.service.auth.admin.updateUserById(person.userId, {
      email: `rls-moved-${token}@${RLS_EMAIL_DOMAIN}`,
      email_confirm: true,
    });
    expect(moveError).toBeNull();
    const row = async () => {
      const { data, error } = await fx.service
        .from('profiles')
        .select('email, is_admin, is_teacher, is_student, full_name, phone')
        .eq('id', person.id)
        .single();
      if (error) throw new Error(error.message);
      return data;
    };
    const before = await row();
    // The profile does not follow the account: that is why the action has to check.
    expect(before.email).toBe(person.email);

    await actAs(caller);
    await expect(inviteUser(person.email, 'Typed Name', 'teacher')).rejects.toThrow(
      'this address is recorded for an account that now uses another one'
    );
    expect(await row()).toEqual(before);
  }, 60_000);
});

// #4055: anyone can sign in to the demo studio, so none of these may reach a
// real person. Every caller here holds the role the action asks for.
describeIfRls('dashboard user actions — a demo account changes nothing', () => {
  type Person = Awaited<ReturnType<typeof createRlsUser>>;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const demoWrites = process.env.DEMO_WRITES_ENABLED;
  const accountIds: string[] = [];
  const shadowIds: string[] = [];
  const addresses: string[] = [];
  let service: SupabaseClient;
  let demoTeacher: Person;
  let demoAdmin: Person;
  /** Per test: the demo teacher's own unclaimed student, a person with an account, a free address. */
  let shadowId: string;
  let person: Person;
  let strangerEmail: string;

  const createPerson = async (role: 'admin' | 'teacher' | 'student', label: string) => {
    const created = await createRlsUser(service, role, `${label}-${token}`, {
      is_development: true,
    });
    accountIds.push(created.userId);
    addresses.push(created.email);
    return created;
  };
  const rowsOf = async (table: string, column: string, value: string) => {
    const { data, error } = await service.from(table).select('*').eq(column, value);
    if (error) throw new Error(`${table}: ${error.message}`);
    return data;
  };
  const strangers = async () => [
    ...(await rowsOf('profiles', 'email', strangerEmail)),
    ...(await rowsOf('profiles', 'invite_email', strangerEmail)),
  ];
  /** Everything the actions could change; a new account would mint a stranger profile. */
  const snapshot = async () => {
    const { data, error } = await service.auth.admin.getUserById(person.userId);
    if (error) throw new Error(error.message);
    return {
      shadow: await rowsOf('profiles', 'id', shadowId),
      links: await rowsOf('teacher_student_links', 'student_id', shadowId),
      person: await rowsOf('profiles', 'id', person.id),
      account: data.user,
      strangers: await strangers(),
    };
  };

  beforeAll(async () => {
    service = createServiceClient();
    demoTeacher = await createPerson('teacher', 'demo');
    demoAdmin = await createPerson('admin', 'demo');
  }, 60_000);

  beforeEach(async () => {
    delete process.env.DEMO_WRITES_ENABLED;
    mockDispatchInvite.mockReset().mockResolvedValue(null);
    const address = `rls-demo-shadow-${shadowIds.length}-${token}@${RLS_EMAIL_DOMAIN}`;
    strangerEmail = `rls-demo-stranger-${shadowIds.length}-${token}@${RLS_EMAIL_DOMAIN}`;
    addresses.push(address, strangerEmail);
    shadowId = await seedRow(service, 'profiles', {
      full_name: `RLS demo shadow ${token}`,
      invite_email: address,
      is_shadow: true,
      is_student: true,
      is_development: true,
    });
    shadowIds.push(shadowId);
    await seedRow(service, 'teacher_student_links', {
      teacher_id: demoTeacher.id,
      student_id: shadowId,
      source: 'manual',
    });
    person = await createPerson('student', 'demo-target');
  }, 60_000);

  afterAll(async () => {
    if (demoWrites === undefined) delete process.env.DEMO_WRITES_ENABLED;
    else process.env.DEMO_WRITES_ENABLED = demoWrites;
    if (!service) return;
    const failed: string[] = [];
    for (const id of accountIds) {
      const { error } = await service.auth.admin.deleteUser(id);
      if (error) failed.push(`account ${id}: ${error.message}`);
    }
    // Shadows, and any profile a call that was not refused made for a free address.
    for (const column of ['email', 'invite_email']) {
      const { error } = await service.from('profiles').delete().in(column, addresses);
      if (error) failed.push(`profiles by ${column}: ${error.message}`);
    }
    const events = await service.from('auth_events').delete().in('user_email', addresses);
    if (events.error) failed.push(`auth_events: ${events.error.message}`);
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it.each<[string, () => Person, () => Promise<unknown>]>([
    ['sendUserInvite', () => demoTeacher, () => sendUserInvite(shadowId)],
    ['inviteShadowUser', () => demoTeacher, () => inviteShadowUser(shadowId, strangerEmail)],
    ['createShadowUser', () => demoTeacher, () => createShadowUser(strangerEmail)],
    ['deleteShadowUser', () => demoTeacher, () => deleteShadowUser(shadowId)],
    [
      'inviteUser, an address with an account',
      () => demoAdmin,
      () => inviteUser(person.email, 'Typed Name', 'admin', '600100200'),
    ],
    ['deleteUser', () => demoAdmin, () => deleteUser(person.id)],
  ])(
    '%s is refused',
    async (_action, caller, call) => {
      const before = await snapshot();
      expect(before.shadow).toHaveLength(1);
      await actAs(caller());

      await expect(call()).rejects.toThrow(TEST_ACCOUNT_MUTATION_ERROR);

      expect(await snapshot()).toEqual(before);
      expect(mockDispatchInvite).not.toHaveBeenCalled();
    },
    60_000
  );

  it('DEMO_WRITES_ENABLED=true lets the demo teacher add a student', async () => {
    process.env.DEMO_WRITES_ENABLED = 'true';
    await actAs(demoTeacher);
    const { userId } = await createShadowUser(strangerEmail);
    expect((await strangers()).map((row) => row.id)).toContain(userId);
    // The audit line is written without await; wait for it so cleanup finds it.
    for (let tries = 0; tries < 20; tries++) {
      if ((await rowsOf('auth_events', 'user_email', strangerEmail)).length > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('no audit line for the created student');
  }, 60_000);
});
