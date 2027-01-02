/**
 * "Delete profile" of a person without a sign-in account (OpenProject #4084):
 * `deleteShadowUser` and the RPC teacher_delete_shadow_student under real
 * sessions on the dev stack.
 *
 * What is pinned here (the RPC raises instead of deleting 0 rows):
 *  - a profile with a sign-in account is refused, through the action and the RPC;
 *  - a teacher or admin profile is refused, also when it carries the shadow flag;
 *  - a shadow student with lessons and assignments is deleted, and those rows
 *    go with it (foreign keys ON DELETE CASCADE) — by its only teacher, and by
 *    an admin even when another teacher teaches it too;
 *  - every refusal has fixed text.
 *
 * Teacher B refused, and a shared student refused to one teacher:
 * shadow-and-invite.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { SHADOW_NOT_UNCLAIMED } from '@/lib/auth/shadow-rpc-errors';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { deleteShadowUser } from './actions';

const NOT_SHADOW = 'Only unclaimed (shadow) profiles can be deleted here';

describeIfRls('deleteShadowUser — what it refuses and what it deletes', () => {
  const token = `${rlsRunId()}-${Math.random().toString(36).slice(2, 6)}`;
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  const profileIds: string[] = [];
  const lessonIds: string[] = [];
  const assignmentIds: string[] = [];

  const exists = async (table: string, ids: string[]) => {
    const { data, error } = await fx.service.from(table).select('id').in('id', ids);
    if (error) throw new Error(error.message);
    return (data ?? []).length;
  };
  const shadow = async (label: string, extra: Record<string, unknown> = {}) => {
    const id = await seedRow(fx.service, 'profiles', {
      full_name: `RLS shadow delete ${label} ${token}`,
      is_shadow: true,
      is_student: true,
      is_development: false,
      ...extra,
    });
    profileIds.push(id);
    return id;
  };
  /** A lesson (whose trigger links the teacher) and an assignment for the student. */
  const teach = async (teacherId: string, studentId: string) => {
    const lessonId = await seedRow(fx.service, 'lessons', {
      teacher_id: teacherId,
      student_id: studentId,
      title: `RLS shadow lesson ${token}`,
      scheduled_at: new Date().toISOString(),
    });
    lessonIds.push(lessonId);
    const assignmentId = await seedRow(fx.service, 'assignments', {
      teacher_id: teacherId,
      student_id: studentId,
      title: `RLS shadow assignment ${token}`,
    });
    assignmentIds.push(assignmentId);
    return { lessonId, assignmentId };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Seeded accounts are demo accounts; the action gate refuses them on writes.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', `shadow-delete-${token}`, {
      is_development: false,
    });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failed: string[] = [];
    const remove = async (table: string, ids: string[]) => {
      if (ids.length === 0) return;
      const { error } = await fx.service.from(table).delete().in('id', ids);
      if (error) failed.push(`${table}: ${error.message}`);
    };
    // Most of these are already gone with their profile; the rest go by id.
    await remove('assignments', assignmentIds);
    await remove('lessons', lessonIds);
    if (profileIds.length > 0) {
      const { error } = await fx.service
        .from('teacher_student_links')
        .delete()
        .in('student_id', profileIds);
      if (error) failed.push(`links: ${error.message}`);
    }
    await remove('profiles', profileIds);
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failed.push(`admin: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failed.push(error.message));
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('refuses a student with a sign-in account, with fixed text, and keeps the row', async () => {
    await actAs(fx.teacherA);
    await expect(deleteShadowUser(fx.studentA1.id)).rejects.toThrow(NOT_SHADOW);

    const { error } = await fx.teacherA.client.rpc('teacher_delete_shadow_student', {
      p_student_id: fx.studentA1.id,
    });
    expect(error?.message).toMatch(/not an unclaimed student/);
    expect(await exists('profiles', [fx.studentA1.id])).toBe(1);
  });

  it('refuses a profile flagged shadow that holds a sign-in account (RPC check)', async () => {
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_shadow: true });
    try {
      await actAs(fx.teacherA);
      await expect(deleteShadowUser(fx.studentA1.id)).rejects.toThrow(SHADOW_NOT_UNCLAIMED);
      await actAs(admin);
      await expect(deleteShadowUser(fx.studentA1.id)).rejects.toThrow(SHADOW_NOT_UNCLAIMED);
      expect(await exists('profiles', [fx.studentA1.id])).toBe(1);
    } finally {
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_shadow: false });
    }
  });

  it('refuses a teacher or an admin profile, also one without an account flagged shadow', async () => {
    await actAs(admin);
    await expect(deleteShadowUser(fx.teacherB.id)).rejects.toThrow(NOT_SHADOW);
    await expect(deleteShadowUser(admin.id)).rejects.toThrow(NOT_SHADOW);

    const staffShadows = [
      await shadow('teacher-flag', { is_student: false, is_teacher: true }),
      await shadow('admin-flag', { is_student: false, is_admin: true }),
    ];
    for (const id of staffShadows) {
      await expect(deleteShadowUser(id)).rejects.toThrow(SHADOW_NOT_UNCLAIMED);
    }
    expect(await exists('profiles', [fx.teacherB.id, admin.id, ...staffShadows])).toBe(4);
  });

  it('its only teacher deletes a shadow student; its lessons and assignments go with it', async () => {
    const id = await shadow('own');
    const { lessonId, assignmentId } = await teach(fx.teacherA.id, id);

    await actAs(fx.teacherA);
    await expect(deleteShadowUser(id)).resolves.toBeUndefined();

    expect(await exists('profiles', [id])).toBe(0);
    expect(await exists('lessons', [lessonId])).toBe(0);
    expect(await exists('assignments', [assignmentId])).toBe(0);
  });

  it('an admin deletes a shadow student two teachers teach, lessons and assignments included', async () => {
    const id = await shadow('admin');
    const a = await teach(fx.teacherA.id, id);
    const b = await teach(fx.teacherB.id, id);

    await actAs(admin);
    await expect(deleteShadowUser(id)).resolves.toBeUndefined();

    expect(await exists('profiles', [id])).toBe(0);
    expect(await exists('lessons', [a.lessonId, b.lessonId])).toBe(0);
    expect(await exists('assignments', [a.assignmentId, b.assignmentId])).toBe(0);
    // The other teachers' students are untouched.
    expect(await exists('lessons', [fx.lessonA.id, fx.lessonB.id])).toBe(2);
  });
});
