/**
 * The admin gate of proxy.ts (`/dashboard/admin/**`) on its own, with real
 * sessions on the real database.
 *
 * Every admin page checks the role too, so a browser test stays green when the
 * gate here is gone. `proxy()` is called directly: what it answers is all there
 * is. `/dashboard/admin/drive-videos` has no check of its own, so for that page
 * the proxy is the only one.
 *
 * Below it, the deactivation gate for the whole dashboard: a person deactivated
 * while signed in keeps a valid session cookie, and the proxy sends them away
 * on the next navigation.
 *
 * The request carries the cookies a browser sign-in sets (`actAs`): GoTrue
 * checks the token, RLS answers the profile lookup, nothing is faked.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  currentSession,
  describeIfRls,
  resumeSession,
  updateRow,
} from '@/lib/testing/rls';

import { proxy } from './proxy';

type Person = Awaited<ReturnType<typeof createRlsUser>>;

const ORIGIN = 'http://localhost:3000';
const ADMIN_PAGE = '/dashboard/admin/debug';

/** The proxy's answer to `path` with the cookies of the signed-in person. */
function answer(path: string) {
  const cookie = [...currentSession()].map(([name, value]) => `${name}=${value}`).join('; ');
  return proxy(new NextRequest(new URL(path, ORIGIN), { headers: { cookie } }));
}

/** What the browser gets for `path`: the address it is sent to, or 'open' for the page itself. */
async function visit(path: string): Promise<string> {
  const response = await answer(path);
  const location = response.headers.get('location');
  if (location) return location.replace(ORIGIN, '');
  expect(response.headers.get('x-middleware-next')).toBe('1');
  return 'open';
}

describeIfRls('proxy — /dashboard/admin is for admins only', () => {
  let service: SupabaseClient;
  const people: Person[] = [];

  /** An ordinary (not demo) account holding exactly these flags. */
  const make = async (tag: string, flags: Record<string, boolean>) => {
    const person = await createRlsUser(service, 'student', `proxy-admin-${tag}`, {
      is_student: false,
      is_development: false,
      ...flags,
    });
    people.push(person);
    return person;
  };

  beforeAll(() => {
    service = createServiceClient();
  });

  afterAll(async () => {
    const failed: string[] = [];
    for (const { userId } of people) {
      const { error } = await service.auth.admin.deleteUser(userId);
      if (error) failed.push(`account ${userId}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it.each<[string, Record<string, boolean>]>([
    ['a teacher', { is_teacher: true }],
    ['a student', { is_student: true }],
    ['a parent', { is_parent: true }],
    ['an account with no role', {}],
    ['everything but an admin', { is_teacher: true, is_student: true, is_parent: true }],
  ])('turns %s back to the dashboard with the "forbidden" notice', async (_who, flags) => {
    await actAs(await make('refused', flags));
    expect(await visit(ADMIN_PAGE)).toBe('/dashboard?error=forbidden');
    // The refusal is about the admin area, not about the person.
    expect(await visit('/dashboard')).toBe('open');
  });

  it('covers every address under /dashboard/admin, and leaves the rest alone', async () => {
    await actAs(await make('paths', { is_teacher: true }));
    for (const path of [
      '/dashboard/admin',
      '/dashboard/admin/drive-videos',
      '/dashboard/admin/lab/songs/1',
      '/dashboard/admin/no-such-page',
    ]) {
      expect([path, await visit(path)]).toEqual([path, '/dashboard?error=forbidden']);
    }
    for (const path of ['/dashboard/users', '/dashboard/songs?view=admin']) {
      expect([path, await visit(path)]).toEqual([path, 'open']);
    }
  });

  it('sends a signed-out visitor to sign-in and keeps the address they asked for', async () => {
    actAsAnonymous();
    expect(await visit(`${ADMIN_PAGE}?tab=crons`)).toBe(
      `/sign-in?redirect=${encodeURIComponent(`${ADMIN_PAGE}?tab=crons`)}`
    );
  });

  it.each<[string, Record<string, boolean>]>([
    ['an admin', { is_admin: true }],
    ['an admin who also teaches', { is_admin: true, is_teacher: true }],
  ])('lets %s through', async (_who, flags) => {
    await actAs(await make('admitted', flags));
    expect(await visit(ADMIN_PAGE)).toBe('open');
    expect(await visit('/dashboard/admin/drive-videos')).toBe('open');
  });

  it('asks the database on every request: a role taken or given counts at once', async () => {
    const person = await make('changed', { is_admin: true });
    await actAs(person);
    const session = currentSession();
    expect(await visit(ADMIN_PAGE)).toBe('open');

    await updateRow(service, 'profiles', person.id, { is_admin: false, is_teacher: true });
    resumeSession(session);
    expect(await visit(ADMIN_PAGE)).toBe('/dashboard?error=forbidden');

    await updateRow(service, 'profiles', person.id, { is_admin: true });
    expect(await visit(ADMIN_PAGE)).toBe('open');
  });

  it('does not believe a role claimed in the account’s own metadata', async () => {
    const person = await make('claims', { is_student: true });
    // user_metadata is what a person can write about themselves.
    const claim = { is_admin: true, role: 'admin', roles: ['admin'] };
    const { error } = await service.auth.admin.updateUserById(person.userId, {
      user_metadata: claim,
    });
    expect(error).toBeNull();
    await actAs(person);
    expect(await visit(ADMIN_PAGE)).toBe('/dashboard?error=forbidden');
  });

  it('a deactivated admin is signed out, not shown the admin area', async () => {
    const person = await make('deactivated', { is_admin: true });
    await actAs(person);
    expect(await visit(ADMIN_PAGE)).toBe('open');
    await updateRow(service, 'profiles', person.id, { is_active: false });
    expect(await visit(ADMIN_PAGE)).toBe('/sign-in?error=account_deactivated');
  });

  it('a deactivated student is signed out of the dashboard; public pages stay open', async () => {
    const person = await make('deactivated-student', { is_student: true });
    await actAs(person);
    const session = currentSession();
    const admitted = await answer('/dashboard');
    expect(admitted.headers.get('location')).toBeNull();
    expect(admitted.headers.get('x-user-id')).toBe(person.userId);

    await updateRow(service, 'profiles', person.id, { is_active: false });
    expect(await visit('/')).toBe('open');
    resumeSession(session);
    const refused = await answer('/dashboard/lessons');
    expect(refused.status).toBe(307);
    expect(refused.headers.get('location')).toBe(`${ORIGIN}/sign-in?error=account_deactivated`);
  });
});
