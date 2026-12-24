/**
 * Whom the teacher's dashboard flags as not practising (owner decision
 * 2026-12-24): only students who can log practice, i.e. who claimed their
 * account. The others are listed apart, to be invited, and no longer take the
 * five places of the list.
 *
 * Read as the signed-in teacher through the functions the page calls. Accounts
 * are real: a claimed one signed in with a password, an invited one got an
 * invitation from the auth server and never opened it.
 */
import '@/tests/helpers/no-log-persist';

import { fetchInviteStates } from '@/lib/services/invite-status';
import { getUnclaimedStudents } from '@/lib/services/teacher-dashboard-accounts-queries';
import { getAtRiskStudents } from '@/lib/services/teacher-dashboard-backfill-queries';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  rlsUserMetadata,
  seedExpectedInvitee,
  seedRow,
  seedTwoTeachers,
  signInAs,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

// The real lookup; one test makes a single call fail.
jest.mock('@/lib/services/invite-status', () => {
  const actual = jest.requireActual('@/lib/services/invite-status');
  return { ...actual, fetchInviteStates: jest.fn(actual.fetchInviteStates) };
});

const HOUR = 3_600_000;
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * HOUR).toISOString();
const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const address = (label: string) => `rls-unclaimed-${label}-${token}@${RLS_EMAIL_DOMAIN}`;

describeIfRls('needs attention and accounts not claimed yet', () => {
  let fx: TwoTeacherFixture;
  let songId = '';
  const accounts: string[] = [];
  const profiles: string[] = [];

  /** The teacher teaches the student, who learns one song. */
  const teach = async (teacher: SeededUser, studentId: string, practised: string | null = null) => {
    const link = await fx.service.rpc('ensure_teacher_student_link', {
      p_teacher_id: teacher.id,
      p_student_id: studentId,
    });
    if (link.error) throw new Error(`link: ${link.error.message}`);
    await seedRow(fx.service, 'student_repertoire', {
      student_id: studentId,
      song_id: songId,
      last_practiced_at: practised,
    });
    return studentId;
  };

  /** An account nobody signed in to, added a month ago. Not the demo's, which is the seeder's default. */
  const account = async (label: string, over: Record<string, unknown> = {}) => {
    const user = await createRlsUser(fx.service, 'student', `${label}-${token}`, {
      is_development: false,
      created_at: daysAgo(30),
      ...over,
    });
    accounts.push(user.userId);
    return user;
  };
  const claimed = async (label: string, over: Record<string, unknown> = {}) => {
    const user = await account(label, over);
    await signInAs(user.email, user.password);
    return user.id;
  };
  /** A student the teacher added: no account, an internal address in `email`. */
  const added = async (label: string, over: Record<string, unknown> = {}) => {
    const id = await seedRow(fx.service, 'profiles', {
      full_name: label,
      is_student: true,
      is_shadow: true,
      created_at: daysAgo(30),
      email: `shadow_${crypto.randomUUID()}@placeholder.com`,
      ...over,
    });
    profiles.push(id);
    return id;
  };
  const invited = async (label: string) => {
    const email = address(label);
    await seedExpectedInvitee(fx.service, email);
    const { data, error } = await fx.service.auth.admin.inviteUserByEmail(email, {
      data: rlsUserMetadata(),
    });
    if (error || !data.user) throw new Error(`invite: ${error?.message}`);
    accounts.push(data.user.id);
    const { data: profile } = await fx.service
      .from('profiles')
      .update({ is_student: true })
      .eq('user_id', data.user.id)
      .select('id')
      .single();
    return (profile as { id: string }).id;
  };

  /** Where teacher A finds the student: flagged, to be invited, or in neither place. */
  const placeOf = async (studentId: string, now = new Date()) => {
    await actAs(fx.teacherA);
    const flag = (await getAtRiskStudents(fx.teacherA.id, now, 50)).find(
      (s) => s.studentId === studentId
    );
    const unclaimed = (await getUnclaimedStudents(fx.teacherA.id, now)).find(
      (s) => s.studentId === studentId
    );
    return {
      flagged: flag ? (flag.daysSincePractice ?? 'never practised') : false,
      invite: unclaimed
        ? { to: unclaimed.inviteAddress, again: unclaimed.isResend, state: unclaimed.state }
        : false,
    };
  };
  const first = (to: string | null) => ({ to, again: false, state: 'not_invited' });
  const off = { is_active: false, deleted_at: new Date().toISOString() };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong(`unclaimed ${token}`);
  }, 60_000);

  // Links and songs in learning go with the accounts and profiles.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    for (const uid of accounts) {
      const { error } = await fx.service.auth.admin.deleteUser(uid);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    const { error } = await fx.service.from('profiles').delete().in('id', profiles);
    if (error) failures.push(`profiles: ${error.message}`);
    await fx.cleanup();
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  type Case = [who: string, make: () => Promise<string>, practised: string | null, place: object];
  it.each<Case>([
    [
      'claimed today, never practised',
      () => claimed('today'),
      null,
      { flagged: 'never practised' },
    ],
    ['claimed, stopped three weeks ago', () => claimed('stop'), daysAgo(21), { flagged: 21 }],
    ['claimed and practising', () => claimed('active'), daysAgo(0), {}],
    // Every new profile starts as archived, so the word hides nobody.
    [
      'archived, with an account',
      () => claimed('arch', { student_status: 'archived' }),
      null,
      { flagged: 'never practised' },
    ],
    [
      'archived, without an account',
      () => added('arch', { student_status: 'archived' }),
      null,
      { invite: first(null) },
    ],
    [
      'added with an address',
      () => added('typed', { invite_email: address('typed') }),
      null,
      { invite: first(address('typed')) },
    ],
    ['added without an address', () => added('none'), null, { invite: first(null) }],
    [
      'a student of the public demo, whom nobody signs in as',
      async () => (await account('demo', { is_development: true })).id,
      null,
      { flagged: 'never practised' },
    ],
  ])('%s', async (_who, make, practised, place) => {
    const id = await teach(fx.teacherA, await make(), practised);
    expect(await placeOf(id)).toEqual({ flagged: false, invite: false, ...place });
  });

  it('deactivated: in neither place, with or without an account', async () => {
    for (const id of [await claimed('off'), await added('off', { invite_email: address('off') })]) {
      await teach(fx.teacherA, id);
      await updateRow(fx.service, 'profiles', id, off);
      expect(await placeOf(id)).toEqual({ flagged: false, invite: false });
    }
  });

  it('invited: to be sent again, and the link is expired after a day', async () => {
    const id = await teach(fx.teacherA, await invited('mail'));
    const invite = { to: address('mail'), again: true };
    expect(await placeOf(id)).toEqual({ flagged: false, invite: { ...invite, state: 'sent' } });
    expect(await placeOf(id, new Date(Date.now() + 25 * HOUR))).toEqual({
      flagged: false,
      invite: { ...invite, state: 'expired' },
    });
  });

  it('changes place at the first sign-in', async () => {
    const user = await account('joins');
    await teach(fx.teacherA, user.id);
    expect(await placeOf(user.id)).toMatchObject({ flagged: false, invite: { to: user.email } });
    await signInAs(user.email, user.password);
    expect(await placeOf(user.id)).toEqual({ flagged: 'never practised', invite: false });
  });

  it('when accounts cannot be read, flags everyone rather than losing who stopped', async () => {
    const id = await teach(fx.teacherA, await added('lookup down'));
    const down = new Error('lookup down');
    jest.mocked(fetchInviteStates).mockRejectedValueOnce(down).mockRejectedValueOnce(down);
    expect(await placeOf(id)).toEqual({ flagged: 'never practised', invite: false });
    expect(await placeOf(id)).toEqual({ flagged: false, invite: first(null) });
  });

  it("is about the teacher's own students, now", async () => {
    const mine = await teach(fx.teacherA, await added('mine'));
    const past = await teach(fx.teacherA, await added('past'));
    await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date(Date.now() + 1000).toISOString() })
      .eq('student_id', past);
    expect(await placeOf(past)).toEqual({ flagged: false, invite: false });

    await actAs(fx.teacherB);
    for (const teacher of [fx.teacherA, fx.teacherB]) {
      const seen = await getUnclaimedStudents(teacher.id, new Date());
      expect(seen.map((s) => s.studentId)).not.toContain(mine);
    }
  });

  it('leaves the five places to students who really stopped', async () => {
    // "Never practised" sorts first: six students without an account used to fill the list.
    for (let n = 0; n < 6; n++) await teach(fx.teacherB, await added(`crowd ${n}`));
    await seedRow(fx.service, 'student_repertoire', {
      student_id: fx.studentB1.id,
      song_id: songId,
      last_practiced_at: daysAgo(30),
    });
    await actAs(fx.teacherB);
    const flags = await getAtRiskStudents(fx.teacherB.id, new Date());
    expect(flags.map((s) => [s.studentId, s.daysSincePractice])).toEqual([[fx.studentB1.id, 30]]);
    expect(await getUnclaimedStudents(fx.teacherB.id, new Date())).toHaveLength(6);
  });
});
