/**
 * "Sign out" ends the session of the browser it was clicked in, always, and no
 * other. On the real auth server, with two browsers of one account.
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

const signOut = () => GET(new Request('http://localhost:3000/auth/signout'));
const signedInAs = async () => (await getUserWithRolesSSR()).user?.email ?? null;

describeIfRls('GET /auth/signout with the account open in two browsers', () => {
  const service = createServiceClient();
  let student: Awaited<ReturnType<typeof createRlsUser>>;

  beforeAll(async () => {
    student = await createRlsUser(service, 'student', 'signout-browsers');
  }, 60_000);

  afterAll(async () => {
    if (student) await service.auth.admin.deleteUser(student.userId);
  });

  /** Signs in twice and leaves the second browser in use; returns the first one's session. */
  const openTwice = async () => {
    await actAs(student);
    const other = currentSession();
    await actAs(student);
    return other;
  };

  it('ends the session here and leaves the other browser signed in', async () => {
    const other = await openTwice();

    const response = await signOut();
    expect(response.status).toBe(303);
    expect(await signedInAs()).toBeNull();

    resumeSession(other);
    expect(await signedInAs()).toBe(student.email);
  });

  it('clears this browser also when the auth server does not answer', async () => {
    await openTwice();
    const realFetch = global.fetch;
    const network = jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes('/auth/v1/logout')) throw new TypeError('fetch failed');
      return realFetch(input, init);
    });
    try {
      expect((await signOut()).status).toBe(303);
    } finally {
      network.mockRestore();
    }

    // What the browser would still send: an emptied cookie is a deleted one.
    expect([...currentSession()].filter(([, value]) => value !== '')).toEqual([]);
    expect(await signedInAs()).toBeNull();
  });

  it('leaves it to a new password to end the session everywhere else', async () => {
    const other = await openTwice();
    const { error } = await (
      await createClient()
    ).auth.updateUser({
      password: `Fresh-${Date.now()}-c3`,
    });
    expect(error).toBeNull();
    expect(await signedInAs()).toBe(student.email);

    resumeSession(other);
    expect(await signedInAs()).toBeNull();
  });
});
