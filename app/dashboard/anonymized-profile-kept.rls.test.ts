/**
 * An anonymised profile is kept (OpenProject #1882, migration
 * 20261223200000): its lessons, assignments and billing stay, so neither an
 * admin nor a teacher may delete it — not through "Delete profile"
 * (deleteShadowUser → teacher_delete_shadow_student) and not with a plain
 * DELETE on their own session. A normal shadow profile is still deletable,
 * and the service role (the test cleanup) still deletes an anonymised one,
 * after its outcome row (restrict).
 *
 * Fixture: an admin and a teacher; a student back-dated 31 days and taught
 * by the teacher, with one past lesson, carried out by the admin (so it has
 * an outcome row); a second anonymised profile seeded with the marker
 * address and an active link to the teacher (so the teacher passes the
 * RPC's "own student" check and meets the refusal itself); a plain shadow
 * student. Cleanup deletes exactly these by id, also when a test fails.
 *
 * @see supabase/migrations/20261223200000_anonymized_profile_kept.sql
 * @see app/dashboard/actions.ts deleteShadowUser
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import { carryOutDeletionRequest } from '@/app/actions/account-deletion-requests';
import { anonymizedEmailFor } from '@/lib/auth/account-deletion.constants';
import { ANONYMIZED_PROFILE_KEPT, SHADOW_NOT_YOURS } from '@/lib/auth/shadow-rpc-errors';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  signInAs,
} from '@/lib/testing/rls';

import { deleteShadowUser } from './actions';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

describeIfRls('an anonymised profile cannot be deleted; its lessons and record stay', () => {
  let service: ReturnType<typeof createServiceClient>;
  const tag = `kept-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const users: Login[] = [];
  const profiles: string[] = []; // seeded without an account
  const links: string[] = [];
  const lessons: string[] = [];
  let admin: Login;
  let teacher: Login;
  let carried: Login;
  let seeded = '';
  let shadow = '';

  const make = async (role: 'admin' | 'teacher' | 'student', label: string, extra = {}) => {
    const user = await createRlsUser(service, role, `${label}-${tag}`, {
      is_development: false,
      ...extra,
    });
    users.push(user);
    return user;
  };
  const exists = async (
    table: 'profiles' | 'lessons' | 'account_deletion_outcomes',
    column: string,
    id: string
  ) => {
    const { data, error } = await service.from(table).select('id').eq(column, id);
    if (error) throw new Error(error.message);
    return (data ?? []).length > 0;
  };

  beforeAll(async () => {
    service = createServiceClient();
    admin = await make('admin', 'admin');
    teacher = await make('teacher', 'teacher');
    carried = await make('student', 'carried', { deletion_requested_at: daysAgo(31) });
    links.push(
      await seedRow(service, 'teacher_student_links', {
        teacher_id: teacher.id,
        student_id: carried.id,
      })
    );
    lessons.push(
      await seedRow(service, 'lessons', {
        teacher_id: teacher.id,
        student_id: carried.id,
        title: `Lesson ${tag}`,
        scheduled_at: daysAgo(3),
        status: 'COMPLETED',
      })
    );
    const id = randomUUID();
    seeded = await seedRow(service, 'profiles', {
      id,
      email: anonymizedEmailFor(id),
      full_name: 'Usunięty użytkownik',
      is_shadow: true,
      is_student: true,
      is_active: false,
      deleted_at: new Date().toISOString(),
    });
    profiles.push(seeded);
    links.push(
      await seedRow(service, 'teacher_student_links', {
        teacher_id: teacher.id,
        student_id: seeded,
      })
    );
    shadow = await seedRow(service, 'profiles', {
      full_name: `RLS shadow ${tag}`,
      is_shadow: true,
      is_student: true,
    });
    profiles.push(shadow);
    await actAs(admin);
    const outcome = await carryOutDeletionRequest({ profileId: carried.id });
    if (!('result' in outcome)) throw new Error(`carry out: ${outcome.error}`);
  }, 120_000);

  afterAll(async () => {
    const failures: string[] = [];
    if (!service) return;
    const ids = [...users.map((u) => u.id), ...profiles];
    const run = async (what: string, query: PromiseLike<{ error: { message: string } | null }>) => {
      const { error } = await query;
      if (error) failures.push(`${what}: ${error.message}`);
    };
    if (lessons.length) await run('lessons', service.from('lessons').delete().in('id', lessons));
    if (links.length)
      await run('links', service.from('teacher_student_links').delete().in('id', links));
    await run('outcomes', service.from('account_deletion_outcomes').delete().in('profile_id', ids));
    for (const user of users) {
      const { error } = await service.auth.admin.deleteUser(user.userId);
      if (error && !/not.?found/i.test(error.message)) failures.push(`auth: ${error.message}`);
    }
    await run('profiles', service.from('profiles').delete().in('id', ids));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  it('the admin cannot delete it through "Delete profile": fixed text, everything stays', async () => {
    await actAs(admin);
    await expect(deleteShadowUser(carried.id)).rejects.toThrow(ANONYMIZED_PROFILE_KEPT);
    await expect(deleteShadowUser(seeded)).rejects.toThrow(ANONYMIZED_PROFILE_KEPT);
    expect(await exists('profiles', 'id', carried.id)).toBe(true);
    expect(await exists('lessons', 'id', lessons[0])).toBe(true);
    expect(await exists('account_deletion_outcomes', 'profile_id', carried.id)).toBe(true);
  });

  it('a teacher who teaches it meets the same refusal; one who does not, "not yours"', async () => {
    await actAs(teacher);
    await expect(deleteShadowUser(seeded)).rejects.toThrow(ANONYMIZED_PROFILE_KEPT);
    // The carried-out one's link ended with the anonymisation.
    await expect(deleteShadowUser(carried.id)).rejects.toThrow(SHADOW_NOT_YOURS);
    const client = await signInAs(teacher.email, teacher.password);
    const { error } = await client.rpc('teacher_delete_shadow_student', { p_student_id: seeded });
    expect(error?.code).toBe('AN410');
    expect(await exists('profiles', 'id', seeded)).toBe(true);
  });

  it("a plain DELETE on the admin's and the teacher's own session is refused too", async () => {
    const asAdmin = await signInAs(admin.email, admin.password);
    for (const id of [carried.id, seeded]) {
      const { error } = await asAdmin.from('profiles').delete().eq('id', id);
      expect(error?.code).toBe('AN410');
    }
    const asTeacher = await signInAs(teacher.email, teacher.password);
    const { data } = await asTeacher.from('profiles').delete().eq('id', seeded).select('id');
    expect(data ?? []).toEqual([]);
    expect(await exists('profiles', 'id', carried.id)).toBe(true);
    expect(await exists('profiles', 'id', seeded)).toBe(true);
    expect(await exists('lessons', 'id', lessons[0])).toBe(true);
    expect(await exists('account_deletion_outcomes', 'profile_id', carried.id)).toBe(true);
  });

  it('a normal shadow profile is still deleted by the admin', async () => {
    await actAs(admin);
    await expect(deleteShadowUser(shadow)).resolves.toBeUndefined();
    expect(await exists('profiles', 'id', shadow)).toBe(false);
  });

  it('the service role deletes an anonymised profile only after its outcome row', async () => {
    const refused = await service.from('profiles').delete().eq('id', carried.id);
    expect(refused.error?.code).toBe('23503');
    expect(await exists('profiles', 'id', carried.id)).toBe(true);
    const outcome = await service
      .from('account_deletion_outcomes')
      .delete()
      .eq('profile_id', carried.id);
    expect(outcome.error).toBeNull();
    const { error } = await service.from('profiles').delete().eq('id', carried.id);
    expect(error).toBeNull();
    expect(await exists('profiles', 'id', carried.id)).toBe(false);
  });
});
