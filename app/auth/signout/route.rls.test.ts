/**
 * Signing out on the real auth server. An empty cookie is not proof: the session
 * has to be dead for a copy of the old cookies too, as another tab or a shared
 * computer may still hold one.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createClient } from '@/lib/supabase/server';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  currentSession,
  describeIfRls,
  resumeSession,
} from '@/lib/testing/rls';
import { GET } from './route';

type Account = Awaited<ReturnType<typeof createRlsUser>>;

const signOut = () => GET(new Request('http://localhost:3000/auth/signout'));
const signedInAs = async () => (await getUserWithRolesSSR()).user?.email ?? null;
/** The cookies the browser would still send: an emptied one is a deleted one. */
const cookiesLeft = () => [...currentSession()].filter(([, value]) => value !== '');

describeIfRls('GET /auth/signout', () => {
  const service = createServiceClient();
  let student: Account;
  let classmate: Account;

  beforeAll(async () => {
    student = await createRlsUser(service, 'student', 'signout');
    classmate = await createRlsUser(service, 'student', 'signout-other');
  }, 60_000);

  afterAll(async () => {
    for (const account of [student, classmate]) {
      if (account) await service.auth.admin.deleteUser(account.userId);
    }
  });

  it('ends the session in this browser and for a copy of its cookies', async () => {
    await actAs(student);
    const copy = currentSession();
    expect(await signedInAs()).toBe(student.email);

    const response = await signOut();
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('http://localhost:3000/sign-in');
    expect(cookiesLeft()).toEqual([]);
    expect(await signedInAs()).toBeNull();

    resumeSession(copy);
    expect(await signedInAs()).toBeNull();
    const { error } = await (await createClient()).auth.refreshSession();
    expect(error).not.toBeNull();
  });

  it('leaves everybody else signed in, and is harmless when the session is already over', async () => {
    await actAs(classmate);
    const other = currentSession();
    await actAs(student);
    const mine = currentSession();

    await signOut();
    resumeSession(mine);
    expect((await signOut()).status).toBe(303);

    resumeSession(other);
    expect(await signedInAs()).toBe(classmate.email);
  });
});
