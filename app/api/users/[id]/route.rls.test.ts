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
import { PROFILE_ANONYMIZED } from '@/lib/auth/shadow-rpc-errors';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  signInAs,
  updateRow,
  type TwoTeacherFixture,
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
  let anonymizedId: string | undefined;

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
    for (const id of [shadowId, anonymizedId]) {
      if (!id) continue;
      const { error } = await service.from('profiles').delete().eq('id', id);
      if (error) failed.push(`profile ${id}: ${error.message}`);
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

  it('a person hidden from the admin (a demo account) is not found, and keeps their sign-in', async () => {
    await updateRow(service, 'profiles', person.id, { is_development: true });
    expect(await remove(person.id)).toEqual({ status: 404, json: { error: 'User not found' } });
    expect((await setActive(person.id, false)).status).toBe(404);
    expect(await isActive(person.id)).toBe(true);
    await expect(signIn()).resolves.toBeDefined();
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

  it('refuses to reactivate an anonymised profile with fixed text (409)', async () => {
    const id = randomUUID();
    anonymizedId = await seedRow(service, 'profiles', {
      id,
      email: `deleted-${id}@anonymized.invalid`,
      full_name: 'Usunięty użytkownik',
      is_shadow: true,
      is_student: true,
      is_active: false,
      deleted_at: new Date().toISOString(),
    });
    expect(await setActive(id, true)).toEqual({ status: 409, json: { error: PROFILE_ANONYMIZED } });
    expect(await isActive(id)).toBe(false);
    // Deactivating it again is still allowed.
    expect((await remove(id)).status).toBe(200);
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

// Anyone can sign in to the demo studio (#4055).
describeIfRls('/api/users/[id] — a demo account changes nobody', () => {
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const demoWrites = process.env.DEMO_WRITES_ENABLED;
  const accountIds: string[] = [];
  let service: SupabaseClient;
  let demoAdmin: Person;
  let demoTeacher: Person;
  /** Per test: a student of the demo teacher, with an account. */
  let target: Person;

  const createPerson = async (role: 'admin' | 'teacher' | 'student') => {
    const created = await createRlsUser(service, role, `demo-${token}`, { is_development: true });
    accountIds.push(created.userId);
    return created;
  };
  const context = () => ({ params: Promise.resolve({ id: target.id }) });
  const put = async (body: Record<string, unknown>) =>
    readResponse(
      await PUT(apiRequest(`/api/users/${target.id}`, { method: 'PUT', body }), context())
    );
  const remove = async () =>
    readResponse(
      await DELETE(apiRequest(`/api/users/${target.id}`, { method: 'DELETE' }), context())
    );
  const snapshot = async () => {
    const profile = await service.from('profiles').select('*').eq('id', target.id).single();
    const account = await service.auth.admin.getUserById(target.userId);
    if (profile.error || account.error) throw new Error('could not read the target');
    return { profile: profile.data, account: account.data.user };
  };

  beforeAll(async () => {
    service = createServiceClient();
    demoAdmin = await createPerson('admin');
    demoTeacher = await createPerson('teacher');
  }, 60_000);

  beforeEach(async () => {
    delete process.env.DEMO_WRITES_ENABLED;
    target = await createPerson('student');
    await seedRow(service, 'teacher_student_links', {
      teacher_id: demoTeacher.id,
      student_id: target.id,
      source: 'manual',
    });
  }, 60_000);

  afterAll(async () => {
    if (demoWrites === undefined) delete process.env.DEMO_WRITES_ENABLED;
    else process.env.DEMO_WRITES_ENABLED = demoWrites;
    if (!service) return;
    const failed: string[] = [];
    // The profile and its links go with the account.
    for (const id of accountIds) {
      const { error } = await service.auth.admin.deleteUser(id);
      if (error) failed.push(`account ${id}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it.each<[string, () => Person, () => ReturnType<typeof put>]>([
    ['PUT by a demo admin', () => demoAdmin, () => put({ full_name: 'Changed', isAdmin: true })],
    ['PUT isActive:false by a demo admin', () => demoAdmin, () => put({ isActive: false })],
    ["PUT by the student's demo teacher", () => demoTeacher, () => put({ full_name: 'Changed' })],
    ['DELETE by a demo admin', () => demoAdmin, remove],
  ])(
    '%s is refused (403)',
    async (_case, caller, call) => {
      const before = await snapshot();
      await actAs(caller());
      expect(await call()).toEqual({ status: 403, json: { error: TEST_ACCOUNT_MUTATION_ERROR } });
      expect(await snapshot()).toEqual(before);
    },
    60_000
  );

  it('DEMO_WRITES_ENABLED=true lets the demo teacher edit their student', async () => {
    process.env.DEMO_WRITES_ENABLED = 'true';
    await actAs(demoTeacher);
    expect((await put({ full_name: `RLS demo renamed ${token}` })).status).toBe(200);
    expect((await snapshot()).profile.full_name).toBe(`RLS demo renamed ${token}`);
  }, 60_000);
});

// A teacher edits only their own student's card; a student edits nobody here.
describeIfRls('/api/users/[id] — teacher and student on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Person;

  const put = async (id: string, body: Record<string, unknown>) =>
    readResponse(
      await PUT(apiRequest(`/api/users/${id}`, { method: 'PUT', body }), {
        params: Promise.resolve({ id }),
      })
    );
  const remove = async (id: string) =>
    readResponse(
      await DELETE(apiRequest(`/api/users/${id}`, { method: 'DELETE' }), {
        params: Promise.resolve({ id }),
      })
    );
  const snapshot = async (id: string) => {
    const profile = await fx.service.from('profiles').select('*').eq('id', id).single();
    const note = await fx.service
      .from('student_private_notes')
      .select('notes')
      .eq('profile_id', id);
    if (profile.error || note.error) throw new Error('could not read the target');
    return { profile: profile.data, note: note.data };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts, which the route refuses before any role check.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', `users-id-${Date.now().toString(36)}`, {
      is_development: false,
    });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // The private notes go with the students' profiles.
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  }, 60_000);

  it.each<[string, () => Promise<Awaited<ReturnType<typeof put>>>, number]>([
    [
      "PUT on another teacher's student",
      () => put(fx.studentB1.id, { full_name: 'Not yours' }),
      403,
    ],
    ['PUT of a role flag on their own student', () => put(fx.studentA1.id, { isAdmin: true }), 403],
    ['PUT isActive on their own student', () => put(fx.studentA1.id, { isActive: false }), 403],
    ['DELETE of their own student', () => remove(fx.studentA1.id), 403],
  ])(
    'a teacher: %s is refused and the row is unchanged',
    async (_case, call, status) => {
      const before = [await snapshot(fx.studentA1.id), await snapshot(fx.studentB1.id)];
      await actAs(fx.teacherA);
      expect((await call()).status).toBe(status);
      expect([await snapshot(fx.studentA1.id), await snapshot(fx.studentB1.id)]).toEqual(before);
    },
    60_000
  );

  it.each<[string, () => Promise<Awaited<ReturnType<typeof put>>>]>([
    ['PUT on their own profile', () => put(fx.studentA1.id, { full_name: 'Self edit' })],
    ['PUT on another student', () => put(fx.studentB1.id, { full_name: 'Other edit' })],
    ['DELETE of another student', () => remove(fx.studentB1.id)],
  ])(
    'a student: %s is refused (403) and the row is unchanged',
    async (_case, call) => {
      const before = [await snapshot(fx.studentA1.id), await snapshot(fx.studentB1.id)];
      await actAs(fx.studentA1);
      expect((await call()).status).toBe(403);
      expect([await snapshot(fx.studentA1.id), await snapshot(fx.studentB1.id)]).toEqual(before);
    },
    60_000
  );

  it("a teacher's goals on their own student land in the private note, not on the profile", async () => {
    await actAs(fx.teacherA);
    expect(await put(fx.studentA1.id, { goals: 'Teacher goals via the route' })).toEqual({
      status: 200,
      json: { id: fx.studentA1.id },
    });
    const after = await snapshot(fx.studentA1.id);
    expect(after.note).toEqual([{ notes: 'Teacher goals via the route' }]);
    expect(after.profile.notes).toBeNull();
  }, 60_000);

  it("an admin's goals land in the private note, not on the profile", async () => {
    await actAs(admin);
    expect((await put(fx.studentB1.id, { goals: 'Admin goals via the route' })).status).toBe(200);
    const after = await snapshot(fx.studentB1.id);
    expect(after.note).toEqual([{ notes: 'Admin goals via the route' }]);
    expect(after.profile.notes).toBeNull();
  }, 60_000);
});
