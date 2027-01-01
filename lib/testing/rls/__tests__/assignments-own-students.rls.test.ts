/**
 * RLS: a teacher assigns homework only to a student they teach
 * (migration 20261203133000_assignments_own_students).
 *
 * seedTwoTeachers gives teacher A a lesson with student A1 and teacher B a
 * lesson with student B1, so A teaches A1 and not B1 under either definition
 * of "own student" (lessons today, teacher_student_links after #1258).
 */

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('assignments RLS — own students only', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 30_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  const insertAs = (
    client: TwoTeacherFixture['teacherA']['client'],
    teacherId: string,
    studentId: string
  ) =>
    client
      .from('assignments')
      .insert({ teacher_id: teacherId, student_id: studentId, title: 'RLS own-students' })
      .select('id')
      .maybeSingle();

  it('teacher A can assign to their own student', async () => {
    const { data, error } = await insertAs(fx.teacherA.client, fx.teacherA.id, fx.studentA1.id);
    expect(error).toBeNull();
    expect(data?.id).toBeTruthy();
  });

  it("teacher A cannot assign to teacher B's student", async () => {
    const { data, error } = await insertAs(fx.teacherA.client, fx.teacherA.id, fx.studentB1.id);
    expect(error).not.toBeNull();
    expect(data).toBeNull();

    const { data: rows } = await fx.service
      .from('assignments')
      .select('id')
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentB1.id);
    expect(rows).toEqual([]);
  });

  it("teacher A cannot move their own assignment to teacher B's student", async () => {
    const { data: own } = await insertAs(fx.teacherA.client, fx.teacherA.id, fx.studentA1.id);
    expect(own?.id).toBeTruthy();

    const { error } = await fx.teacherA.client
      .from('assignments')
      .update({ student_id: fx.studentB1.id })
      .eq('id', own!.id);
    expect(error).not.toBeNull();

    const { data: after } = await fx.service
      .from('assignments')
      .select('student_id')
      .eq('id', own!.id)
      .single();
    expect(after?.student_id).toBe(fx.studentA1.id);
  });

  it('teacher A can still edit their own assignment for their own student', async () => {
    const { data: own } = await insertAs(fx.teacherA.client, fx.teacherA.id, fx.studentA1.id);
    const { error } = await fx.teacherA.client
      .from('assignments')
      .update({ title: 'RLS own-students (edited)' })
      .eq('id', own!.id);
    expect(error).toBeNull();
  });
});
