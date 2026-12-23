/**
 * proxy.ts and a deactivated account, on the real dev stack: a person who is
 * deactivated while signed in keeps a valid session cookie, and the proxy is
 * what sends them away from /dashboard on the next navigation (it reads
 * profiles.is_active under the person's own session and signs them out).
 *
 * The request carries the cookies a real browser sign-in sets (`actAs`), so
 * GoTrue checks the JWT and RLS answers the profile lookup; nothing is faked.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

import { actAs, createRlsUser, createServiceClient, describeIfRls } from '@/lib/testing/rls';

import { proxy } from './proxy';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

/** The request the browser sends to `path` with the session `actAs` signed in. */
async function signedInRequest(path: string): Promise<NextRequest> {
  const jar = await cookies();
  const cookieHeader = jar
    .getAll()
    .map(({ name, value }) => `${name}=${value}`)
    .join('; ');
  return new NextRequest(new URL(path, 'http://localhost:3000'), {
    headers: { cookie: cookieHeader },
  });
}

describeIfRls('proxy — a deactivated person is sent away from the dashboard', () => {
  const service = createServiceClient();
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let student: Login;

  const setActive = async (isActive: boolean) => {
    const { error } = await service
      .from('profiles')
      .update({ is_active: isActive })
      .eq('id', student.id);
    if (error) throw new Error(error.message);
  };

  beforeAll(async () => {
    // Not a demo account: the profile must be visible to its own session.
    student = await createRlsUser(service, 'student', `proxy-inactive-${tag}`, {
      is_development: false,
    });
  }, 60_000);

  afterAll(async () => {
    if (student) await service.auth.admin.deleteUser(student.userId);
  }, 60_000);

  it('lets an active signed-in student into the dashboard', async () => {
    await actAs(student);
    const response = await proxy(await signedInRequest('/dashboard'));
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-user-id')).toBe(student.userId);
  });

  it('redirects the same session to sign-in once the profile is deactivated', async () => {
    await actAs(student);
    const request = await signedInRequest('/dashboard/lessons');
    await setActive(false);
    try {
      const response = await proxy(request);
      expect(response.status).toBe(307);
      const location = new URL(response.headers.get('location') ?? '');
      expect(location.pathname).toBe('/sign-in');
      expect(location.searchParams.get('error')).toBe('account_deactivated');
    } finally {
      await setActive(true);
    }
  });

  it('a public page stays open to the deactivated session', async () => {
    await actAs(student);
    const request = await signedInRequest('/');
    await setActive(false);
    try {
      const response = await proxy(request);
      expect(response.headers.get('location')).toBeNull();
    } finally {
      await setActive(true);
    }
  });
});
