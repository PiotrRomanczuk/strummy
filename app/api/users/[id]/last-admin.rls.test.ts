/**
 * Admin role and deactivation through PUT/DELETE /api/users/[id], end to end
 * on the dev stack (OpenProject #4086).
 *
 * The dev database has real admins, so "the last admin" cannot be reached
 * here without committing their demotion. This suite proves the other half:
 * an admin who is not the last one can still be demoted and deactivated, and
 * nobody but an admin changes roles. The refusal of the last admin is proven
 * on the database in lib/testing/rls/__tests__/last-active-admin.rls.test.ts,
 * its 409 answer in lib/auth/last-admin-guard.unit.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { DELETE, PUT } from './route';

type Person = Awaited<ReturnType<typeof createRlsUser>>;
type Flags = { is_admin: boolean; is_teacher: boolean; is_student: boolean; is_active: boolean };

describeIfRls('/api/users/[id] — admin role and deactivation (#4086)', () => {
  const people: Person[] = [];
  let service: SupabaseClient;
  let caller: Person;
  let otherAdmin: Person;
  let teacher: Person;
  let student: Person;

  const make = async (role: 'admin' | 'teacher' | 'student') => {
    const person = await createRlsUser(service, role, 'last-admin-route', {
      is_development: false,
    });
    people.push(person);
    return person;
  };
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
  const flags = async (id: string): Promise<Flags> => {
    const { data, error } = await service
      .from('profiles')
      .select('is_admin, is_teacher, is_student, is_active')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return data as Flags;
  };

  beforeAll(async () => {
    service = createServiceClient();
    caller = await make('admin');
    otherAdmin = await make('admin');
    teacher = await make('teacher');
    student = await make('student');
  }, 60_000);

  afterAll(async () => {
    if (!service) return;
    const failed: string[] = [];
    // The profile goes with its account; none of these is the last admin.
    for (const person of people) {
      const { error } = await service.auth.admin.deleteUser(person.userId);
      if (error) failed.push(`account ${person.userId}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  describe('as an admin', () => {
    beforeAll(() => actAs(caller), 60_000);

    it('demotes another admin who is not the last one, and promotes them back', async () => {
      expect((await put(otherAdmin.id, { isAdmin: false })).status).toBe(200);
      expect((await flags(otherAdmin.id)).is_admin).toBe(false);
      expect((await put(otherAdmin.id, { isAdmin: true })).status).toBe(200);
      expect((await flags(otherAdmin.id)).is_admin).toBe(true);
    }, 60_000);

    it('deactivates another admin who is not the last one, and reactivates them', async () => {
      expect(await remove(otherAdmin.id)).toEqual({ status: 200, json: { success: true } });
      expect((await flags(otherAdmin.id)).is_active).toBe(false);
      expect((await put(otherAdmin.id, { isActive: true })).status).toBe(200);
      expect((await flags(otherAdmin.id)).is_active).toBe(true);
    }, 60_000);

    it('may set every role of a person to false: the person then has no role', async () => {
      const body = { isAdmin: false, isTeacher: false, isStudent: false, isParent: false };
      expect((await put(teacher.id, body)).status).toBe(200);
      expect(await flags(teacher.id)).toEqual({
        is_admin: false,
        is_teacher: false,
        is_student: false,
        is_active: true,
      });
      expect((await put(teacher.id, { isTeacher: true })).status).toBe(200);
    }, 60_000);
  });

  it('refuses a teacher who sends isAdmin:true (403), for themselves or a student', async () => {
    await actAs(teacher);
    const refused = { status: 403, json: { error: 'Only an admin can change this field' } };
    expect(await put(teacher.id, { isAdmin: true })).toEqual(refused);
    expect(await put(student.id, { isAdmin: true })).toEqual(refused);
    expect((await remove(otherAdmin.id)).status).toBe(403);
    expect((await flags(teacher.id)).is_admin).toBe(false);
    expect((await flags(student.id)).is_admin).toBe(false);
    expect((await flags(otherAdmin.id)).is_active).toBe(true);
  }, 60_000);

  it('refuses a student (403) and an anonymous caller (401)', async () => {
    await actAs(student);
    expect((await put(student.id, { isAdmin: true })).status).toBe(403);
    expect((await put(otherAdmin.id, { isAdmin: false })).status).toBe(403);
    expect((await remove(otherAdmin.id)).status).toBe(403);
    actAsAnonymous();
    expect((await put(otherAdmin.id, { isAdmin: false })).status).toBe(401);
    expect((await remove(otherAdmin.id)).status).toBe(401);
    expect(await flags(student.id)).toMatchObject({ is_admin: false });
    expect(await flags(otherAdmin.id)).toMatchObject({ is_admin: true, is_active: true });
  }, 60_000);
});
