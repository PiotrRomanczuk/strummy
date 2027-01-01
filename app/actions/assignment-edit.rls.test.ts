/**
 * The assignment form's server actions under real sessions (`actAs`), on the
 * dev stack: a teacher creates and edits homework only for their own students
 * (#1261, #1083).
 *
 * `createAssignmentAction` asks `canActOnStudent` before the insert and the
 * insert policy asks `teacher_teaches_student` again; `updateAssignmentAction`
 * relies on RLS alone. The unit tests (assignment-edit.create.test.ts, .update.test.ts)
 * stub both, so only a real database shows that a refused call writes nothing.
 *
 * @see app/actions/assignment-edit.ts
 * @see supabase/migrations/20261203133000_assignments_own_students.sql
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getAssignmentLesson } from '@/lib/services/assignment-lesson';
import { getLessonAssignments } from '@/lib/services/lesson-detail-queries';
import { createAssignmentAction, updateAssignmentAction } from './assignment-edit';

describeIfRls('assignment form actions — own students only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let assignmentA: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const title = `RLS form assignment ${token}`;
  const createdIds: string[] = [];

  const pairCount = async (teacherId: string, studentId: string) => {
    const { count } = await fx.service
      .from('assignments')
      .select('id', { count: 'exact', head: true })
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId);
    return count;
  };
  const titleOf = async (id: string) => {
    const { data } = await fx.service.from('assignments').select('title').eq('id', id).single();
    return (data as { title: string }).title;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    assignmentA = await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title,
    });
    createdIds.push(assignmentA);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('notification_queue').delete().in('entity_id', createdIds);
    await fx.service.from('assignments').delete().in('id', createdIds);
    await fx.cleanup();
  });

  describe('createAssignmentAction', () => {
    it('refuses an anonymous caller', async () => {
      actAsAnonymous();
      await expect(
        createAssignmentAction({ studentId: fx.studentA1.id, title: 'RLS anon' })
      ).resolves.toEqual({ error: 'unauthorized' });
    });

    it('refuses a student, even for their own record', async () => {
      await actAs(fx.studentA1);
      await expect(
        createAssignmentAction({ studentId: fx.studentA1.id, title: 'RLS self-assigned' })
      ).resolves.toEqual({ error: 'forbidden' });
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(1);
    });

    it("teacher B cannot assign to teacher A's student and nothing is written", async () => {
      await actAs(fx.teacherB);
      await expect(
        createAssignmentAction({ studentId: fx.studentA1.id, title: 'RLS cross-teacher' })
      ).resolves.toEqual({ error: 'not_your_student' });
      expect(await pairCount(fx.teacherB.id, fx.studentA1.id)).toBe(0);
    });

    it("teacher B cannot write in teacher A's name", async () => {
      await actAs(fx.teacherB);
      await expect(
        createAssignmentAction({
          studentId: fx.studentB1.id,
          teacherId: fx.teacherA.id,
          title: 'RLS impersonation',
        })
      ).resolves.toEqual({ error: 'forbidden' });
      expect(await pairCount(fx.teacherA.id, fx.studentB1.id)).toBe(0);
    });

    it('teacher A assigns to their own student — the refusals are not blanket', async () => {
      await actAs(fx.teacherA);
      const result = await createAssignmentAction({
        studentId: fx.studentA1.id,
        title: `${title} (new)`,
      });
      if (!('assignmentId' in result)) throw new Error(result.error);
      createdIds.push(result.assignmentId);
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(2);
    });

    it("teacher B cannot put homework on teacher A's lesson, even for their own student", async () => {
      await actAs(fx.teacherB);
      await expect(
        createAssignmentAction({
          studentId: fx.studentB1.id,
          lessonId: fx.lessonA.id,
          title: 'RLS foreign lesson',
        })
      ).resolves.toEqual({ error: 'lesson_unavailable' });
      expect(await pairCount(fx.teacherB.id, fx.studentB1.id)).toBe(0);
    });

    it("teacher A's homework from a lesson is listed on that lesson", async () => {
      await actAs(fx.teacherA);
      const result = await createAssignmentAction({
        studentId: fx.studentA1.id,
        lessonId: fx.lessonA.id,
        title: `${title} (from lesson)`,
      });
      if (!('assignmentId' in result)) throw new Error(result.error);
      createdIds.push(result.assignmentId);
      const listed = await getLessonAssignments(fx.lessonA.id);
      expect(listed.map((row) => row.id)).toEqual([result.assignmentId]);
      // The edit test below expects the lesson to hold only its own row.
      await fx.service.from('assignments').delete().eq('id', result.assignmentId);
    });

    it('a deleted lesson takes no homework', async () => {
      const gone = await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: `${title} (deleted lesson)`,
        scheduled_at: '2031-01-01T10:00:00Z',
        deleted_at: new Date().toISOString(),
      });
      await actAs(fx.teacherA);
      const result = await createAssignmentAction({
        studentId: fx.studentA1.id,
        lessonId: gone,
        title: 'RLS deleted lesson',
      });
      await fx.service.from('lessons').delete().eq('id', gone);
      expect(result).toEqual({ error: 'lesson_unavailable' });
    });
  });

  describe('getAssignmentLesson (the form opened from a lesson)', () => {
    const open = (user: { id: string }, lessonId?: string) =>
      getAssignmentLesson({ profileId: user.id, isAdmin: false, isTeacher: true }, lessonId);

    it('gives teacher A their lesson with its student, and teacher B nothing', async () => {
      await actAs(fx.teacherA);
      const lesson = { id: fx.lessonA.id, studentId: fx.studentA1.id };
      expect(await open(fx.teacherA, fx.lessonA.id)).toEqual(lesson);
      await actAs(fx.teacherB);
      expect(await open(fx.teacherB, fx.lessonA.id)).toBeUndefined();
    });

    it.each([undefined, '', 'not-a-uuid'])('ignores %p', async (lessonId) => {
      await actAs(fx.teacherA);
      expect(await open(fx.teacherA, lessonId)).toBeUndefined();
    });
  });

  describe('updateAssignmentAction', () => {
    it('refuses an anonymous caller (unchanged)', async () => {
      actAsAnonymous();
      await expect(
        updateAssignmentAction(assignmentA, { studentId: fx.studentA1.id, title: 'RLS anon' })
      ).resolves.toEqual({ error: 'unauthorized' });
      expect(await titleOf(assignmentA)).toBe(title);
    });

    it("teacher B cannot edit teacher A's assignment (not found, unchanged)", async () => {
      await actAs(fx.teacherB);
      await expect(
        updateAssignmentAction(assignmentA, { studentId: fx.studentA1.id, title: 'RLS hijacked' })
      ).resolves.toEqual({ error: 'not_found' });
      expect(await titleOf(assignmentA)).toBe(title);
    });

    it('the student cannot edit their own assignment through the form action', async () => {
      await actAs(fx.studentA1);
      await expect(
        updateAssignmentAction(assignmentA, { studentId: fx.studentA1.id, title: 'RLS by student' })
      ).resolves.toEqual({ error: 'forbidden' });
      expect(await titleOf(assignmentA)).toBe(title);
    });

    it('teacher A edits their own assignment', async () => {
      await actAs(fx.teacherA);
      await expect(
        updateAssignmentAction(assignmentA, { studentId: fx.studentA1.id, title: `${title} (ed)` })
      ).resolves.toEqual({ assignmentId: assignmentA });
      expect(await titleOf(assignmentA)).toBe(`${title} (ed)`);
    });

    // Homework quick-assigned on a lesson has no due date, so the teacher opens
    // it to add one. The edit form has no lesson field: it sends no `lessonId`.
    it("homework given on a lesson is still on the lesson's page after an edit", async () => {
      const onLesson = await seedRow(fx.service, 'assignments', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        lesson_id: fx.lessonA.id,
        title: `${title} (lesson)`,
      });
      createdIds.push(onLesson);
      await actAs(fx.teacherA);
      await expect(
        updateAssignmentAction(onLesson, {
          studentId: fx.studentA1.id,
          title: `${title} (lesson)`,
          dueDate: '2026-12-31',
        })
      ).resolves.toEqual({ assignmentId: onLesson });
      expect(await getLessonAssignments(fx.lessonA.id)).toEqual([
        { id: onLesson, title: `${title} (lesson)`, dueDate: '2026-12-31', status: 'not_started' },
      ]);
    });
  });
});
