/**
 * RLS acceptance tests for teacher_update_student (#1178, migration
 * 20261127130000): a teacher edits and archives the students they teach, and
 * nothing else — no other teacher's student, no staff profile, no role flag.
 */

import {
  createRlsUser,
  describeIfRls,
  rlsRunId,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '../index';
import { canEditStudent, updateOwnStudent } from '@/lib/services/teacher-student-edit';

describeIfRls('teacher_update_student RLS', () => {
  let fx: TwoTeacherFixture;

  const profile = async (id: string) =>
    (
      await fx.service
        .from('profiles')
        .select('full_name, skill_level, student_status, is_admin, is_teacher')
        .eq('id', id)
        .single()
    ).data;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 30_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('the teacher edits and archives their own student', async () => {
    const { error } = await fx.teacherA.client.rpc('teacher_update_student', {
      p_student_id: fx.studentA1.id,
      p_changes: { full_name: 'RLS Renamed', skill_level: 'advanced', student_status: 'archived' },
    });
    expect(error).toBeNull();
    expect(await profile(fx.studentA1.id)).toMatchObject({
      full_name: 'RLS Renamed',
      skill_level: 'advanced',
      student_status: 'archived',
    });
  });

  it("the service wrappers: own student passes, another teacher's is forbidden", async () => {
    const scope = { profileId: fx.teacherA.id, isAdmin: false, isTeacher: true };
    await expect(canEditStudent(scope, fx.studentA1.id, fx.teacherA.client)).resolves.toBe(true);
    await expect(canEditStudent(scope, fx.studentB1.id, fx.teacherA.client)).resolves.toBe(false);
    await expect(
      updateOwnStudent(fx.teacherA.client, fx.studentA1.id, { full_name: 'RLS Renamed' })
    ).resolves.toEqual({ error: null, isForbidden: false });
    const refused = await updateOwnStudent(fx.teacherA.client, fx.studentB1.id, {
      full_name: 'Hijacked',
    });
    expect(refused.isForbidden).toBe(true);
    expect(refused.error).toEqual(expect.any(String));
  });

  it("refuses another teacher's student and leaves the row as it was", async () => {
    const before = await profile(fx.studentB1.id);
    const { error } = await fx.teacherA.client.rpc('teacher_update_student', {
      p_student_id: fx.studentB1.id,
      p_changes: { full_name: 'Hijacked' },
    });
    expect(error?.code).toBe('42501');
    expect(await profile(fx.studentB1.id)).toEqual(before);
  });

  it.each([{ is_admin: true }, { is_teacher: true }, { is_active: false }, { email: 'x@y.z' }])(
    'refuses a role or account field %p, even on their own student',
    async (changes) => {
      const { error } = await fx.teacherA.client.rpc('teacher_update_student', {
        p_student_id: fx.studentA1.id,
        p_changes: { full_name: 'Sneaky', ...changes },
      });
      expect(error?.code).toBe('42501');
      expect(await profile(fx.studentA1.id)).toMatchObject({
        full_name: 'RLS Renamed',
        is_admin: false,
        is_teacher: false,
      });
    }
  );

  it('refuses a staff profile', async () => {
    const { error } = await fx.teacherA.client.rpc('teacher_update_student', {
      p_student_id: fx.teacherB.id,
      p_changes: { full_name: 'Renamed teacher' },
    });
    expect(error?.code).toBe('42501');
  });

  it('a student cannot use it, not even on themselves', async () => {
    const { error } = await fx.studentA1.client.rpc('teacher_update_student', {
      p_student_id: fx.studentA1.id,
      p_changes: { student_status: 'active' },
    });
    expect(error?.code).toBe('42501');
    expect(await profile(fx.studentA1.id)).toMatchObject({ student_status: 'archived' });
  });

  it('a direct UPDATE by the teacher still changes nothing', async () => {
    await fx.teacherA.client
      .from('profiles')
      .update({ full_name: 'Direct write' })
      .eq('id', fx.studentA1.id);
    expect(await profile(fx.studentA1.id)).toMatchObject({ full_name: 'RLS Renamed' });
  });

  // #79: a student the teacher just added has a link but no lesson yet.
  describe('a linked student with no lesson yet', () => {
    let newStudent: { id: string; userId: string };

    beforeAll(async () => {
      newStudent = await createRlsUser(fx.service, 'student', `rls-79-${rlsRunId()}`);
      const { error } = await fx.service
        .from('teacher_student_links')
        .insert({ teacher_id: fx.teacherA.id, student_id: newStudent.id, source: 'created' });
      if (error) throw new Error(`seed link failed: ${error.message}`);
    });

    afterAll(async () => {
      if (newStudent) await fx.service.auth.admin.deleteUser(newStudent.userId);
    });

    it('the linking teacher edits them; another teacher cannot', async () => {
      const refused = await fx.teacherB.client.rpc('teacher_update_student', {
        p_student_id: newStudent.id,
        p_changes: { full_name: 'Not yours' },
      });
      expect(refused.error?.message).toMatch(/not your student/);

      const { error } = await fx.teacherA.client.rpc('teacher_update_student', {
        p_student_id: newStudent.id,
        p_changes: { full_name: 'RLS New Student', instrument: 'Bass' },
      });
      expect(error).toBeNull();
      expect(await profile(newStudent.id)).toMatchObject({ full_name: 'RLS New Student' });
    });

    it('ending the collaboration ends the right to edit', async () => {
      // ended_at must not precede created_at (a check constraint); take the
      // database's own timestamp, not this machine's clock, and fail loudly.
      const { data: link } = await fx.service
        .from('teacher_student_links')
        .select('id, created_at')
        .eq('teacher_id', fx.teacherA.id)
        .eq('student_id', newStudent.id)
        .single();
      const endedAt = new Date(Date.parse(link!.created_at as string) + 1000).toISOString();
      const ended = await fx.service
        .from('teacher_student_links')
        .update({ ended_at: endedAt })
        .eq('id', link!.id);
      expect(ended.error).toBeNull();

      const { error } = await fx.teacherA.client.rpc('teacher_update_student', {
        p_student_id: newStudent.id,
        p_changes: { full_name: 'After the end' },
      });
      expect(error?.message).toMatch(/not your student/);
    });
  });
});
