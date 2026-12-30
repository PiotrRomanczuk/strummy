/**
 * The server session seam on the real dev stack: the cookies are the ones a
 * real sign-in sets (`actAs`) and the auth server checks every token; nothing
 * is faked.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  currentSession,
  describeIfRls,
  resumeSession,
  signInAs,
} from '@/lib/testing/rls';

import { getBearerUser, getSessionUser, signOutServer } from './session';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

describeIfRls('session seam — who is signed in', () => {
  const service = createServiceClient();
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let student: Login;

  beforeAll(async () => {
    student = await createRlsUser(service, 'student', `session-seam-${tag}`);
  }, 60_000);

  afterAll(async () => {
    if (student) await service.auth.admin.deleteUser(student.userId);
  }, 60_000);

  it('answers null for a visitor without a session', async () => {
    actAsAnonymous();
    await expect(getSessionUser()).resolves.toBeNull();
  });

  it('returns the account behind the session cookie, by account id and not profile id', async () => {
    await actAs(student);
    const user = await getSessionUser();
    expect(user).toMatchObject({
      id: student.userId,
      email: student.email,
      emailVerified: true,
    });
    expect(user?.id).not.toBe(student.id);
    expect(user?.identities.map((identity) => identity.provider)).toEqual(['email']);
  });

  it('accepts a bearer session token whatever the cookie says', async () => {
    const client = await signInAs(student.email, student.password);
    const { data } = await client.auth.getSession();
    actAsAnonymous();
    await expect(getBearerUser(data.session?.access_token ?? '')).resolves.toMatchObject({
      id: student.userId,
    });
  });

  it('answers null for a bearer token the auth server did not issue', async () => {
    actAsAnonymous();
    await expect(getBearerUser('not-a-session-token')).resolves.toBeNull();
  });

  it('signs this session out and leaves the same account signed in elsewhere', async () => {
    await actAs(student);
    const elsewhere = currentSession();
    await actAs(student);
    const here = currentSession();

    await expect(signOutServer()).resolves.toEqual({ error: null });

    // The cookies this browser held name nobody now, also when sent again.
    resumeSession(here);
    await expect(getSessionUser()).resolves.toBeNull();
    // `scope: 'local'`: the other device keeps its session.
    resumeSession(elsewhere);
    await expect(getSessionUser()).resolves.toMatchObject({ id: student.userId });
  });
});
