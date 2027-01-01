/**
 * SECURITY DEFINER trigger functions keep firing after EXECUTE on them was
 * taken from public, anon and authenticated
 * (migration `20261208090100_definer_triggers_search_path_grants.sql`).
 *
 * Postgres checks EXECUTE on a trigger function only when the trigger is
 * created, never when it fires. These tests pin that: a signed-in teacher
 * writes through its own session, and every trigger on the path still leaves
 * its trace (read back with the service client):
 *   - profiles insert → initialize_notification_preferences,
 *   - lessons insert → set_lesson_number(s), track_lesson_changes, tr_audit_lessons,
 *   - lessons update → track_lesson_changes,
 *   - lessons delete → tr_audit_lessons only (20270101020000: the history goes with the lesson),
 *   - assignments insert → tr_assignment_history_status, tr_audit_assignments.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { querySync, readRlsDbUrl } from '../catalog';
import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const itWithDb = readRlsDbUrl() ? it : it.skip;

describeIfRls('SECURITY DEFINER triggers fire for a signed-in teacher', () => {
  let fx: TwoTeacherFixture;
  let lessonId: string;
  let assignmentId: string;

  const count = async (table: string, column: string, value: string): Promise<number> => {
    const { count: n, error } = await fx.service
      .from(table)
      .select('id', { count: 'exact', head: true })
      .eq(column, value);
    if (error) throw new Error(`${table} read failed: ${error.message}`);
    return n ?? 0;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();

    const lesson = await fx.teacherA.client
      .from('lessons')
      .insert({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS trigger lesson',
        scheduled_at: '2030-05-01T10:00:00Z',
      })
      .select('id')
      .single();
    if (lesson.error || !lesson.data) throw new Error(`lesson: ${lesson.error?.message}`);
    lessonId = lesson.data.id;

    const assignment = await fx.teacherA.client
      .from('assignments')
      .insert({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS trigger assignment',
        status: 'not_started',
      })
      .select('id')
      .single();
    if (assignment.error || !assignment.data) {
      throw new Error(`assignment: ${assignment.error?.message}`);
    }
    assignmentId = assignment.data.id;
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (assignmentId) await fx.service.from('assignments').delete().eq('id', assignmentId);
    if (lessonId) await fx.service.from('lessons').delete().eq('id', lessonId);
    await fx.cleanup();
  });

  it('initialised notification preferences for a new profile', async () => {
    expect(await count('notification_preferences', 'profile_id', fx.studentA1.id)).toBeGreaterThan(
      0
    );
  });

  it('numbered the lesson and recorded its creation', async () => {
    const { data } = await fx.service
      .from('lessons')
      .select('lesson_teacher_number')
      .eq('id', lessonId)
      .single();
    expect(data?.lesson_teacher_number).toEqual(expect.any(Number));
    expect(await count('lesson_history', 'lesson_id', lessonId)).toBe(1);
    expect(await count('audit_log', 'entity_id', lessonId)).toBeGreaterThan(0);
  });

  it('records a reschedule made by the teacher', async () => {
    const { error } = await fx.teacherA.client
      .from('lessons')
      .update({ scheduled_at: '2030-05-02T10:00:00Z' })
      .eq('id', lessonId);
    expect(error).toBeNull();
    expect(await count('lesson_history', 'lesson_id', lessonId)).toBe(2);
  });

  it('records the assignment in its history and the audit log', async () => {
    expect(await count('assignment_history', 'assignment_id', assignmentId)).toBeGreaterThan(0);
    expect(await count('audit_log', 'entity_id', assignmentId)).toBeGreaterThan(0);
  });

  it('keeps the whole lesson in the audit log when it is deleted for good', async () => {
    const id = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS deleted lesson',
      scheduled_at: '2030-05-03T10:00:00Z',
    });
    expect(await count('lesson_history', 'lesson_id', id)).toBe(1);
    const { error } = await fx.service.from('lessons').delete().eq('id', id);
    expect(error).toBeNull();

    const { data } = await fx.service
      .from('audit_log')
      .select('changes')
      .match({ entity_id: id, action: 'deleted' });
    expect(data).toHaveLength(1);
    expect(JSON.stringify(data)).toContain('RLS deleted lesson');
    expect(await count('lesson_history', 'lesson_id', id)).toBe(0);
  });

  // The delete branch could only leave a warning in the Postgres log, which no API shows.
  itWithDb('writes lesson history on insert and update, never on delete', () => {
    const [trigger] = querySync<{ on_insert: boolean; on_update: boolean; on_delete: boolean }>(`
      select (tgtype & 4) > 0 as on_insert, (tgtype & 16) > 0 as on_update, (tgtype & 8) > 0 as on_delete
        from pg_trigger
       where tgrelid = 'public.lessons'::regclass
         and tgfoid = 'public.track_lesson_changes'::regproc`);
    expect(trigger).toEqual({ on_insert: true, on_update: true, on_delete: false });
  });
});
