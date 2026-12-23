/**
 * Deactivating a person on the real auth server (OpenProject #1476).
 *
 * `profiles.id` and `auth.users.id` are different values, and a ban sent to
 * the wrong one changes nothing. Only a real sign-in shows whether it worked:
 * each step here ends with the person trying their password.
 *
 * @see app/api/users/[id]/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  signInAs,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { DELETE, PUT } from './route';

type Person = Awaited<ReturnType<typeof createRlsUser>>;

describeIfRls('/api/users/[id] — a deactivated person cannot sign in', () => {
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const accountIds: string[] = [];
  let service: SupabaseClient;
  let admin: Person;
  let person: Person;
  let shadowId: string | undefined;

  const createPerson = async (role: 'admin' | 'student') => {
    const created = await createRlsUser(service, role, `ban-${token}`, { is_development: false });
    accountIds.push(created.userId);
    return created;
  };
  const remove = async (id: string) =>
    readResponse(
      await DELETE(apiRequest(`/api/users/${id}`, { method: 'DELETE' }), {
        params: Promise.resolve({ id }),
      })
    );
  const setActive = async (id: string, isActive: boolean) =>
    readResponse(
      await PUT(apiRequest(`/api/users/${id}`, { method: 'PUT', body: { isActive } }), {
        params: Promise.resolve({ id }),
      })
    );
  const signIn = () => signInAs(person.email, person.password);
  const isActive = async (id: string) => {
    const { data, error } = await service
      .from('profiles')
      .select('is_active')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return data.is_active;
  };

  beforeAll(async () => {
    service = createServiceClient();
    admin = await createPerson('admin');
    await actAs(admin);
  }, 60_000);

  beforeEach(async () => {
    person = await createPerson('student');
    // The bug hides when the two ids are equal.
    expect(person.id).not.toBe(person.userId);
    await expect(signIn()).resolves.toBeDefined();
  }, 60_000);

  afterAll(async () => {
    if (!service) return;
    const failed: string[] = [];
    if (shadowId) {
      const { error } = await service.from('profiles').delete().eq('id', shadowId);
      if (error) failed.push(`profile ${shadowId}: ${error.message}`);
    }
    // The profile goes with its account.
    for (const id of accountIds) {
      const { error } = await service.auth.admin.deleteUser(id);
      if (error) failed.push(`account ${id}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('DELETE refuses the sign-in, PUT isActive:true allows it again', async () => {
    expect(await remove(person.id)).toEqual({ status: 200, json: { success: true } });
    expect(await isActive(person.id)).toBe(false);
    await expect(signIn()).rejects.toThrow(/banned/i);

    expect((await setActive(person.id, true)).status).toBe(200);
    expect(await isActive(person.id)).toBe(true);
    await expect(signIn()).resolves.toBeDefined();
  }, 60_000);

  it('PUT isActive:false refuses the sign-in', async () => {
    const { status, json } = await setActive(person.id, false);
    expect(status).toBe(200);
    expect(json).not.toHaveProperty('warning');
    expect(await isActive(person.id)).toBe(false);
    await expect(signIn()).rejects.toThrow(/banned/i);
  }, 60_000);

  it('deactivates a shadow profile, which has no account (200)', async () => {
    shadowId = await seedRow(service, 'profiles', {
      full_name: `RLS ban shadow ${token}`,
      is_shadow: true,
      is_student: true,
    });
    expect((await remove(shadowId)).status).toBe(200);
    expect(await isActive(shadowId)).toBe(false);
  }, 60_000);

  it('answers 404 for a profile that does not exist', async () => {
    const notFound = { status: 404, json: { error: 'User not found' } };
    expect(await remove(randomUUID())).toEqual(notFound);
    expect(await setActive(randomUUID(), false)).toEqual(notFound);
  }, 60_000);

  it('refuses an admin their own profile on both methods (400)', async () => {
    expect((await remove(admin.id)).status).toBe(400);
    expect((await setActive(admin.id, false)).status).toBe(400);
    expect(await isActive(admin.id)).toBe(true);
  }, 60_000);

  it('refuses an admin removing their own admin role, not another admin’s (#4053)', async () => {
    const put = async (id: string, body: Record<string, unknown>) =>
      readResponse(
        await PUT(apiRequest(`/api/users/${id}`, { method: 'PUT', body }), {
          params: Promise.resolve({ id }),
        })
      );
    const isAdmin = async (id: string) => {
      const { data, error } = await service
        .from('profiles')
        .select('is_admin')
        .eq('id', id)
        .single();
      if (error) throw new Error(error.message);
      return data.is_admin;
    };

    expect(await put(admin.id, { isAdmin: false })).toEqual({
      status: 400,
      json: { error: 'You cannot remove your own admin role' },
    });
    expect((await put(admin.id, { full_name: `RLS renamed ${token}` })).status).toBe(200);
    expect(await isAdmin(admin.id)).toBe(true);

    const other = await createPerson('admin');
    expect((await put(other.id, { isAdmin: false })).status).toBe(200);
    expect(await isAdmin(other.id)).toBe(false);
  }, 60_000);
});
