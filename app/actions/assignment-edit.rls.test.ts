/**
 * The assignment form's server actions under real sessions (`actAs`), on the
 * dev stack: a teacher creates and edits homework only for their own students
 * (#1261, #1083).
 *
 * `createAssignmentAction` asks `canActOnStudent` before the insert and the
 * insert policy asks `teacher_teaches_student` again; `updateAssignmentAction`
 * relies on RLS alone. The mocked assignment-edit.test.ts stubs both, so only
 * a real database shows that a refused call writes nothing.
 *
 * @see app/actions/assignment-edit.ts
 * @see supabase/migrations/20261203133000_assignments_own_students.sql
 */
// First: stops the app logger writing system_logs (see the module).
import '@/lib/testing/rls/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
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
      ).resolves.toEqual({ error: 'Unauthorized' });
    });

    it('refuses a student, even for their own record', async () => {
      await actAs(fx.studentA1);
      await expect(
        createAssignmentAction({ studentId: fx.studentA1.id, title: 'RLS self-assigned' })
      ).resolves.toEqual({ error: 'Only teachers and admins can create assignments' });
      expect(await pairCount(fx.teacherA.id, fx.studentA1.id)).toBe(1);
    });

    it("teacher B cannot assign to teacher A's student and nothing is written", async () => {
      await actAs(fx.teacherB);
      await expect(
        createAssignmentAction({ studentId: fx.studentA1.id, title: 'RLS cross-teacher' })
      ).resolves.toEqual({ error: 'You can only create assignments for your own students' });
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
      ).resolves.toEqual({ error: 'Teachers can only create assignments for themselves' });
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
  });

  describe('updateAssignmentAction', () => {
    it("teacher B cannot edit teacher A's assignment (not found, unchanged)", async () => {
      await actAs(fx.teacherB);
      await expect(
        updateAssignmentAction(assignmentA, { studentId: fx.studentA1.id, title: 'RLS hijacked' })
      ).resolves.toEqual({ error: 'Assignment not found' });
      expect(await titleOf(assignmentA)).toBe(title);
    });

    it('the student cannot edit their own assignment through the form action', async () => {
      await actAs(fx.studentA1);
      await expect(
        updateAssignmentAction(assignmentA, { studentId: fx.studentA1.id, title: 'RLS by student' })
      ).resolves.toEqual({ error: 'Only teachers and admins can update assignments' });
      expect(await titleOf(assignmentA)).toBe(title);
    });

    it('teacher A edits their own assignment', async () => {
      await actAs(fx.teacherA);
      await expect(
        updateAssignmentAction(assignmentA, { studentId: fx.studentA1.id, title: `${title} (ed)` })
      ).resolves.toEqual({ assignmentId: assignmentA });
      expect(await titleOf(assignmentA)).toBe(`${title} (ed)`);
    });
  });
});
