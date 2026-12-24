/**
 * POST /api/users: a teacher adds a student with an invite address that
 * somebody in Strummy already has, on the real database.
 *
 * The typical case is a student who learns with two teachers: the second one
 * adds them like a new person. The student then had two profiles, one of them
 * impossible to claim (its address has an account already), and the second
 * teacher's lessons and homework went to the profile nobody signs in to.
 * Such a student is given to the second teacher by an admin instead.
 *
 * Real route handler, real sessions; every write is read back. The one mail an
 * accepted request sends is replaced by a fake.
 *
 * @see app/api/users/route.ts
 * @see app/api/users/create-user-guards.ts
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  rlsUserMetadata,
  seedExpectedInvitee,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { ADDRESS_TAKEN } from './create-user-guards';
import { POST } from './route';

jest.mock('@/lib/auth/auth-event-logger', () => ({
  ...jest.requireActual('@/lib/auth/auth-event-logger'),
  logShadowUserCreated: jest.fn(),
  logInviteSent: jest.fn(),
  logInviteFailed: jest.fn(),
}));

describeIfRls('POST /api/users — an invite address somebody already has', () => {
  let fx: TwoTeacherFixture;
  let waitingOfA: string;
  let invitedAccount: string;
  let inviteUserByEmail: jest.SpyInstance;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const address = (label: string) => `rls-taken-${label}-${token}@${RLS_EMAIL_DOMAIN}`;
  const fullName = `RLS taken address ${token}`;

  const addStudent = async (inviteEmail: string) =>
    readResponse<{ id?: string; error?: string; inviteSent?: boolean }>(
      await POST(
        apiRequest('/api/users', {
          body: { email: '', full_name: fullName, isStudent: true, inviteEmail },
        })
      )
    );
  const createdRows = async () => {
    const { data, error } = await fx.service
      .from('profiles')
      .select('id, invite_email')
      .eq('full_name', fullName);
    if (error) throw new Error(error.message);
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Seeded accounts are demo accounts; the gate refuses them on writes.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    waitingOfA = await seedRow(fx.service, 'profiles', {
      full_name: `RLS taken waiting ${token}`,
      invite_email: address('waiting'),
      is_shadow: true,
      is_student: true,
    });
    // An invite creates the account at once: the address moves from invite_email to email.
    await seedExpectedInvitee(fx.service, address('invited'));
    const { data: invited, error } = await fx.service.auth.admin.createUser({
      email: address('invited'),
      user_metadata: rlsUserMetadata(),
    });
    if (error || !invited.user) throw new Error(`seed invited account: ${error?.message}`);
    invitedAccount = invited.user.id;
    inviteUserByEmail = jest
      .spyOn(Object.getPrototypeOf(fx.service.auth.admin), 'inviteUserByEmail')
      .mockResolvedValue({ data: { user: null }, error: null });
    await actAs(fx.teacherB);
  }, 60_000);

  // Per test, so that one wrongly added student does not fail the cases after it.
  afterEach(async () => {
    inviteUserByEmail.mockClear();
    await fx.service.from('profiles').delete().eq('full_name', fullName);
  });

  afterAll(async () => {
    inviteUserByEmail?.mockRestore();
    if (!fx) return;
    // The invited student's profile goes with the account it was claimed by.
    if (invitedAccount) await fx.service.auth.admin.deleteUser(invitedAccount);
    if (waitingOfA) await fx.service.from('profiles').delete().eq('id', waitingOfA);
    await fx.cleanup();
  });

  it.each<[string, () => string]>([
    ["another teacher's student with an account", () => fx.studentA1.email],
    ["the caller's own student", () => fx.studentB1.email],
    ['the same, typed in capitals with a space', () => ` ${fx.studentA1.email.toUpperCase()} `],
    ['a student nobody has invited yet', () => address('waiting')],
    ['a student invited, but without a password yet', () => address('invited')],
    ['a teacher', () => fx.teacherA.email],
    ['the caller themself', () => fx.teacherB.email],
  ])('refuses the address of %s and creates nobody (409)', async (_who, taken) => {
    const { status, json } = await addStudent(taken());
    expect({ status, json }).toEqual({ status: 409, json: { error: ADDRESS_TAKEN } });
    expect(await createdRows()).toEqual([]);
    expect(inviteUserByEmail).not.toHaveBeenCalled();
  });

  it('the same form sent twice at once adds one student and sends one invite', async () => {
    const free = address('free');
    const answers = await Promise.all([addStudent(free), addStudent(free)]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409]);
    const added = answers.find((answer) => answer.status === 201);
    expect(added?.json.inviteSent).toBe(true);
    expect(await createdRows()).toEqual([{ id: added?.json.id, invite_email: free }]);
    expect(inviteUserByEmail.mock.calls.map(([to]) => to)).toEqual([free]);
  });
});
