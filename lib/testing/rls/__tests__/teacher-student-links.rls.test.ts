/**
 * RLS acceptance tests for migration 20261203130000 (#1073): the explicit
 * teacher↔student link is the definition of "own student".
 *
 * Fixture: teacher A teaches A1, teacher B teaches B1 (seedTwoTeachers inserts
 * one lesson each, so the lesson trigger made both links). Teacher A then adds
 * a shadow student with their own client — the way POST /api/users does — and
 * the profile trigger must link it before any lesson exists.
 */

import { randomUUID } from 'node:crypto';

import { RLS_EMAIL_DOMAIN, createSignedInRlsUser, describeIfRls, seedTwoTeachers } from '../index';
import type { SeededUser, TwoTeacherFixture } from '../index';

describeIfRls('teacher_student_links', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let shadowId = '';
  const lessonIds: string[] = [];
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const roster = async (client: TwoTeacherFixture['service'], teacherId: string) => {
    const { data, error } = await client
      .from('teacher_students')
      .select('student_id')
      .eq('teacher_id', teacherId);
    expect(error).toBeNull();
    return (data ?? []).map((r: { student_id: string }) => r.student_id);
  };

  const lessonFor = (teacherId: string, studentId: string) => ({
    teacher_id: teacherId,
    student_id: studentId,
    title: 'RLS links lesson',
    scheduled_at: '2030-06-01T10:00:00Z',
  });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `links-admin-${tag}`);
    // Not read back in the insert: the link that shows the row to the teacher
    // is made by an AFTER INSERT trigger (profiles_select_staff, 20261223150000).
    const newId = randomUUID();
    const { error } = await fx.teacherA.client.from('profiles').insert({
      id: newId,
      email: `rls-links-shadow-${tag}@${RLS_EMAIL_DOMAIN}`,
      full_name: `RLS links shadow ${tag}`,
      is_student: true,
      is_shadow: true,
    });
    if (error) throw new Error(`shadow insert failed: ${error.message}`);
    shadowId = newId;
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (lessonIds.length > 0) {
      const { error } = await fx.service.from('lessons').delete().in('id', lessonIds);
      if (error) failures.push(`lessons: ${error.message}`);
    }
    if (shadowId) {
      const { error } = await fx.service.from('profiles').delete().eq('id', shadowId);
      if (error) failures.push(`shadow: ${error.message}`);
    }
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failures.push(`admin: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('a lesson makes a link: each teacher sees only their own student', async () => {
    const rosterA = await roster(fx.teacherA.client, fx.teacherA.id);
    expect(rosterA).toContain(fx.studentA1.id);
    expect(rosterA).not.toContain(fx.studentB1.id);
  });

  it('a student the teacher adds is theirs before any lesson', async () => {
    expect(await roster(fx.teacherA.client, fx.teacherA.id)).toContain(shadowId);
    const { data } = await fx.service
      .from('teacher_student_links')
      .select('source')
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', shadowId)
      .single();
    expect(data?.source).toBe('created');
    expect(await roster(fx.teacherB.client, fx.teacherB.id)).not.toContain(shadowId);
  });

  it('the creating teacher can schedule the first lesson; another teacher cannot', async () => {
    const own = await fx.teacherA.client
      .from('lessons')
      .insert(lessonFor(fx.teacherA.id, shadowId))
      .select('id')
      .single();
    expect(own.error).toBeNull();
    if (own.data) lessonIds.push(own.data.id);

    const other = await fx.teacherB.client
      .from('lessons')
      .insert(lessonFor(fx.teacherB.id, shadowId));
    expect(other.error?.code).toBe('42501');
  });

  it('a teacher cannot create a link directly', async () => {
    const { error } = await fx.teacherA.client
      .from('teacher_student_links')
      .insert({ teacher_id: fx.teacherA.id, student_id: fx.studentB1.id });
    expect(error?.code).toBe('42501');
  });

  it("a teacher cannot see or end another teacher's link", async () => {
    const { data } = await fx.teacherA.client
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherB.id)
      .select('id');
    expect(data ?? []).toHaveLength(0);
    expect(await roster(fx.service, fx.teacherB.id)).toContain(fx.studentB1.id);
  });

  it('a teacher may change only ended_at', async () => {
    const { error } = await fx.teacherA.client
      .from('teacher_student_links')
      .update({ student_id: fx.studentB1.id })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentA1.id);
    expect(error?.code).toBe('42501');
  });

  it('a student reads their own links only', async () => {
    const { data, error } = await fx.studentA1.client
      .from('teacher_student_links')
      .select('teacher_id, student_id');
    expect(error).toBeNull();
    expect(data?.length).toBeGreaterThan(0);
    expect(data?.every((r) => r.student_id === fx.studentA1.id)).toBe(true);
  });

  it('an admin sees every link', async () => {
    const { data } = await admin.client
      .from('teacher_student_links')
      .select('student_id')
      .in('student_id', [fx.studentA1.id, fx.studentB1.id]);
    expect(new Set((data ?? []).map((r) => r.student_id))).toEqual(
      new Set([fx.studentA1.id, fx.studentB1.id])
    );
  });

  it('ending the collaboration removes the student from the roster and cannot be undone', async () => {
    const ended = await fx.teacherA.client
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', shadowId)
      .is('ended_at', null)
      .select('id');
    expect(ended.error).toBeNull();
    expect(ended.data).toHaveLength(1);
    expect(await roster(fx.teacherA.client, fx.teacherA.id)).not.toContain(shadowId);

    const reopen = await fx.teacherA.client
      .from('teacher_student_links')
      .update({ ended_at: null })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', shadowId);
    expect(reopen.error?.code).toBe('42501');

    // The student and the lesson history stay.
    const { count } = await fx.service
      .from('lessons')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', shadowId);
    expect(count).toBe(1);
  });
});
