/**
 * RLS acceptance tests for `lessons` (spec 02 §DoD-3).
 *
 * Proves teacher isolation and student own-only visibility against a real
 * Supabase via the two-teacher harness (auth → JWT → RLS path).
 */

import {
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '../index';
import {
  getLessonsHandler,
  updateLessonHandler,
  deleteLessonHandler,
} from '@/app/api/lessons/handlers';

const teacherProfile = { isAdmin: false, isTeacher: true, isStudent: false };
const studentProfile = { isAdmin: false, isTeacher: false, isStudent: true };

describeIfRls('lessons RLS — teacher isolation + student own-only', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 30_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('teacher sees their own lesson', async () => {
    const { data, error } = await fx.teacherA.client
      .from('lessons')
      .select('id, teacher_id')
      .eq('id', fx.lessonA.id)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.id).toBe(fx.lessonA.id);
  });

  it("teacher CANNOT see another teacher's lesson", async () => {
    const { data, error } = await fx.teacherA.client
      .from('lessons')
      .select('id')
      .eq('id', fx.lessonB.id)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it('student sees their own lesson', async () => {
    const { data, error } = await fx.studentA1.client
      .from('lessons')
      .select('id, student_id')
      .eq('id', fx.lessonA.id)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.student_id).toBe(fx.studentA1.id);
  });

  it("student CANNOT see another student's lesson", async () => {
    const { data, error } = await fx.studentA1.client
      .from('lessons')
      .select('id')
      .eq('id', fx.lessonB.id)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  /**
   * Regression tests for a confirmed IDOR: /api/lessons GET used the admin
   * (service-role) client with no app-side filter, so any authenticated user
   * — via getLessonsHandler with no query params — got every lesson in the
   * system. These call the production handler functions directly with a
   * real, RLS-scoped per-role client, exactly as the routes do post-fix.
   */
  describe('getLessonsHandler — RLS-scoped list, no cross-role leakage', () => {
    it('student sees only their own lesson, never the other student/teacher pair', async () => {
      const result = await getLessonsHandler(fx.studentA1.client, fx.studentA1, studentProfile, {});
      expect(result.status).toBe(200);
      const ids = (result.lessons as { id: string }[]).map((l) => l.id);
      expect(ids).toContain(fx.lessonA.id);
      expect(ids).not.toContain(fx.lessonB.id);
    });

    it("teacher sees only their own lesson, never the other teacher's — even with no query params", async () => {
      const result = await getLessonsHandler(fx.teacherA.client, fx.teacherA, teacherProfile, {});
      expect(result.status).toBe(200);
      const ids = (result.lessons as { id: string }[]).map((l) => l.id);
      expect(ids).toContain(fx.lessonA.id);
      expect(ids).not.toContain(fx.lessonB.id);
    });

    // The read policy shows a deleted lesson to its teacher; the list is what hides it.
    it('a deleted lesson leaves the list of its teacher and its student', async () => {
      const id = await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS deleted lesson',
        scheduled_at: '2030-04-01T10:00:00Z',
      });
      const listed = async () => {
        const answers = [
          await getLessonsHandler(fx.teacherA.client, fx.teacherA, teacherProfile, {}),
          await getLessonsHandler(fx.studentA1.client, fx.studentA1, studentProfile, {}),
        ];
        return answers.map(({ status, lessons }) => ({
          status,
          isListed: (lessons as { id: string }[]).some((lesson) => lesson.id === id),
        }));
      };

      const shown = { status: 200, isListed: true };
      expect(await listed()).toEqual([shown, shown]);
      await updateRow(fx.service, 'lessons', id, { deleted_at: new Date().toISOString() });
      const hidden = { status: 200, isListed: false };
      expect(await listed()).toEqual([hidden, hidden]);
    });
  });

  /**
   * Regression tests for the horizontal-privilege RLS gap on UPDATE/DELETE
   * (lessons_update_policy / lessons_delete_policy / the legacy duplicate
   * lessons_update / lessons_delete — all previously granted to ANY teacher,
   * not the owning one). Fixed by migration
   * 20260715120001_scope_lessons_update_delete_to_teacher.sql.
   */
  describe('updateLessonHandler / deleteLessonHandler — teacher ownership scoping', () => {
    it("teacher A cannot update teacher B's lesson", async () => {
      const result = await updateLessonHandler(
        fx.teacherA.client,
        fx.teacherA,
        teacherProfile,
        fx.lessonB.id,
        { notes: 'hijacked by teacher A' }
      );
      expect(result.status).toBe(404);

      const { data } = await fx.service
        .from('lessons')
        .select('notes')
        .eq('id', fx.lessonB.id)
        .single();
      expect(data?.notes).not.toBe('hijacked by teacher A');
    });

    it("teacher A cannot delete teacher B's lesson", async () => {
      const result = await deleteLessonHandler(
        fx.teacherA.client,
        fx.teacherA,
        teacherProfile,
        fx.lessonB.id
      );
      expect(result.status).toBe(404);

      const { data } = await fx.service
        .from('lessons')
        .select('deleted_at')
        .eq('id', fx.lessonB.id)
        .single();
      expect(data?.deleted_at).toBeNull();
    });
  });

  /**
   * may_teach_student (migrations 20261125200000, 20261223160000): a teacher
   * gives lessons only to students they have an active link with. A student
   * without one is assigned by an admin (unlinked-student-assignment.rls.test.ts).
   */
  describe('lessons only with own students', () => {
    const lessonFor = (studentId: string) => ({
      teacher_id: fx.teacherA.id,
      student_id: studentId,
      title: 'RLS takeover attempt',
      scheduled_at: '2030-05-01T10:00:00Z',
    });

    it("teacher A cannot give a lesson to teacher B's student", async () => {
      const { error } = await fx.teacherA.client.from('lessons').insert(lessonFor(fx.studentB1.id));
      expect(error?.code).toBe('42501');
      const { count } = await fx.service
        .from('lessons')
        .select('id', { count: 'exact', head: true })
        .eq('teacher_id', fx.teacherA.id)
        .eq('student_id', fx.studentB1.id);
      expect(count).toBe(0);
    });

    it("teacher A cannot move an own lesson to teacher B's student", async () => {
      const { error } = await fx.teacherA.client
        .from('lessons')
        .update({ student_id: fx.studentB1.id })
        .eq('id', fx.lessonA.id);
      expect(error?.code).toBe('42501');
      const { data } = await fx.service
        .from('lessons')
        .select('student_id')
        .eq('id', fx.lessonA.id)
        .single();
      expect(data?.student_id).toBe(fx.studentA1.id);
    });

    it('teacher A gives a further lesson to an own student, not to an unlinked newcomer', async () => {
      const newcomer = await createRlsUser(fx.service, 'student', `newcomer-${Date.now()}`);
      try {
        const own = await fx.teacherA.client.from('lessons').insert(lessonFor(fx.studentA1.id));
        expect(own.error).toBeNull();
        const other = await fx.teacherA.client.from('lessons').insert(lessonFor(newcomer.id));
        expect(other.error?.code).toBe('42501');
      } finally {
        await fx.service.auth.admin.deleteUser(newcomer.userId);
      }
    });
  });
});
