/**
 * Who may read a sign-in account, and what comes back: real session, real auth
 * server. The page shows whatever this returns, so a leak here is a leak there.
 */
import {
  actAs,
  actAsAnonymous,
  createSignedInRlsUser,
  createServiceClient,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedExpectedInvitee,
  type SeededUser,
} from '@/lib/testing/rls';
import { getAuthAccount } from './auth-account-queries';

describeIfRls('getAuthAccount', () => {
  const service = () => createServiceClient();
  let admin: SeededUser;
  let teacher: SeededUser;
  let student: SeededUser;
  let shadowId = '';

  beforeAll(async () => {
    const db = service();
    admin = await createSignedInRlsUser(db, 'admin', 'account');
    teacher = await createSignedInRlsUser(db, 'teacher', 'account');
    student = await createSignedInRlsUser(db, 'student', 'account');
    shadowId = await seedExpectedInvitee(
      db,
      `rls-account-shadow-${Date.now().toString(36)}@${RLS_EMAIL_DOMAIN}`
    );
  }, 60_000);

  afterAll(async () => {
    if (shadowId) await service().from('profiles').delete().eq('id', shadowId);
    for (const user of [admin, teacher, student]) {
      if (user) await service().auth.admin.deleteUser(user.userId);
    }
  });

  it('gives an admin the whole account of another person', async () => {
    await actAs(admin);
    const result = await getAuthAccount(student.id);
    expect(result).toMatchObject({
      status: 'ok',
      profile: { id: student.id },
      account: {
        id: student.userId,
        email: student.email,
        email_confirmed_at: expect.any(String),
        last_sign_in_at: expect.any(String),
        identities: [expect.objectContaining({ provider: 'email' })],
      },
    });
  });

  it('never carries a password hash or a one-time token', async () => {
    await actAs(admin);
    const text = JSON.stringify(await getAuthAccount(student.id));
    expect(text).not.toMatch(/password"|_token|\$2[aby]\$/);
  });

  it('says so when a profile has no account yet', async () => {
    await actAs(admin);
    expect(await getAuthAccount(shadowId)).toMatchObject({ status: 'no-account' });
  });

  it('refuses a teacher and a student, even about themselves', async () => {
    for (const user of [teacher, student]) {
      await actAs(user);
      expect(await getAuthAccount(student.id)).toEqual({ status: 'forbidden' });
    }
  });

  it('refuses a visitor', async () => {
    await actAsAnonymous();
    expect(await getAuthAccount(student.id)).toEqual({ status: 'signed-out' });
  });

  it.each(['not-an-id', '00000000-0000-4000-8000-000000000000'])(
    'finds nothing for %s',
    async (id) => {
      await actAs(admin);
      expect(await getAuthAccount(id)).toEqual({ status: 'not-found' });
    }
  );
});
