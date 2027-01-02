/**
 * "Assign a student to a teacher" — the real server action under real sessions
 * (`actAs`), on the dev stack (OpenProject #4087, #4091).
 *
 * The action writes with the admin's own client, so the links insert policy
 * (admins only) is the boundary; the mocked unit test cannot show that a
 * teacher or a student is refused by the database as well. Covered here: the
 * assigned teacher sees and schedules the student at once; a repeat changes
 * nothing; ending an ended link is harmless; with two teachers, ending one
 * collaboration leaves the other intact, and an admin resumes the ended one.
 * Last, what the admin's card reads: the student's links and the teachers to pick.
 *
 * Fixture: seedTwoTeachers plus users made for this file. Cleanup deletes the
 * lessons it recorded by id and the accounts it created; their links cascade.
 *
 * @see app/actions/teacher-student-links.ts
 * @see lib/services/teacher-student-assign.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
import { getTeacherStudentIds } from '@/lib/access/teacher-student-check';
import { getStudentCollaborations } from '@/lib/services/teacher-student-assign';
import { createClient } from '@/lib/supabase/server';
import { assignStudentToTeacher, endCollaboration } from './teacher-student-links';

type Login = Awaited<ReturnType<typeof createRlsUser>>;
type Client = TwoTeacherFixture['service'];

const NOBODY = randomUUID();

describeIfRls('assignStudentToTeacher — only an admin starts a collaboration', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;
  let untaught: Login;
  let shared: Login;
  let leaving: Login;
  let inactiveTeacher: Login;
  let deletedTeacher: Login;
  let deletedStudent: Login;
  /** Teaches and takes lessons. */
  let both: Login;
  const users: Login[] = [];
  const lessonIds: string[] = [];
  const tag = `asg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const make = async (role: 'admin' | 'teacher' | 'student', label: string, extra = {}) => {
    const user = await createRlsUser(fx.service, role, `${label}-${tag}`, {
      is_development: false,
      ...extra,
    });
    users.push(user);
    return user;
  };
  const links = async (teacherId: string, studentId: string) => {
    const { data, error } = await fx.service
      .from('teacher_student_links')
      .select('id, ended_at')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId);
    expect(error).toBeNull();
    return {
      active: (data ?? []).filter((row) => row.ended_at === null).length,
      total: (data ?? []).length,
    };
  };
  const scheduleAs = async (client: Client, teacherId: string, studentId: string) => {
    const result = await client
      .from('lessons')
      .insert({
        teacher_id: teacherId,
        student_id: studentId,
        title: `RLS assign ${tag}`,
        scheduled_at: '2030-08-01T10:00:00Z',
      })
      .select('id')
      .single();
    if (result.data) lessonIds.push(result.data.id);
    return result;
  };
  const editAs = (client: Client, studentId: string) =>
    client.rpc('teacher_update_student', {
      p_student_id: studentId,
      p_changes: { phone: '+48 500 000 000' },
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await make('admin', 'admin');
    untaught = await make('student', 'untaught');
    shared = await make('student', 'shared');
    leaving = await make('student', 'leaving', { deletion_requested_at: new Date().toISOString() });
    inactiveTeacher = await make('teacher', 'inactive', { is_active: false });
    const deleted = { deleted_at: new Date().toISOString() };
    deletedTeacher = await make('teacher', 'deleted-teacher', deleted);
    deletedStudent = await make('student', 'deleted-student', deleted);
    both = await make('teacher', 'both', { is_student: true });
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (lessonIds.length > 0) {
      const { error } = await fx.service.from('lessons').delete().in('id', lessonIds);
      if (error) failures.push(`lessons: ${error.message}`);
    }
    for (const user of users) {
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('anonymous, a teacher and a student cannot call the action', async () => {
    const input = { studentId: untaught.id, teacherId: fx.teacherB.id };
    actAsAnonymous();
    await expect(assignStudentToTeacher(input)).resolves.toEqual({ error: 'Unauthorized' });
    await actAs(fx.teacherB);
    await expect(assignStudentToTeacher(input)).resolves.toEqual({ error: 'Forbidden' });
    await actAs(fx.studentA1);
    await expect(assignStudentToTeacher(input)).resolves.toEqual({ error: 'Forbidden' });
    expect(await links(fx.teacherB.id, untaught.id)).toEqual({ active: 0, total: 0 });
  });

  it('a teacher and a student cannot insert the link themselves', async () => {
    const byTeacher = await fx.teacherB.client
      .from('teacher_student_links')
      .insert({ teacher_id: fx.teacherB.id, student_id: untaught.id });
    expect(byTeacher.error?.code).toBe('42501');
    const byStudent = await fx.studentA1.client
      .from('teacher_student_links')
      .insert({ teacher_id: fx.teacherA.id, student_id: fx.studentA1.id, source: 'manual' });
    expect(byStudent.error).not.toBeNull();
    expect(await links(fx.teacherB.id, untaught.id)).toEqual({ active: 0, total: 0 });
  });

  it.each([
    // Not student B1: an admin does not see a development account, so it would count as nobody.
    ['a student as the teacher', () => fx.studentA1.id, () => untaught.id, 'teacher'],
    ['an inactive teacher', () => inactiveTeacher.id, () => untaught.id, 'teacher'],
    ['a deleted teacher', () => deletedTeacher.id, () => untaught.id, 'teacher'],
    ['a teacher who does not exist', () => NOBODY, () => untaught.id, 'teacher'],
    ['a teacher as the student', () => fx.teacherB.id, () => fx.teacherA.id, 'student'],
    ['a student who asked to be deleted', () => fx.teacherB.id, () => leaving.id, 'student'],
    ['a deleted student', () => fx.teacherB.id, () => deletedStudent.id, 'student'],
    ['a person as their own teacher', () => both.id, () => both.id, 'student'],
  ])('an admin is refused %s, and no link appears', async (_case, teacherId, studentId, kind) => {
    await actAs(admin);
    const error =
      kind === 'teacher'
        ? 'The chosen person is not an active teacher'
        : 'This profile is not an active student';
    await expect(
      assignStudentToTeacher({ studentId: studentId(), teacherId: teacherId() })
    ).resolves.toEqual({ error });
    expect((await links(teacherId(), studentId())).total).toBe(0);
  });

  it('an admin assigns: teacher B sees the student at once and can schedule; a repeat changes nothing', async () => {
    await actAs(admin);
    const input = { studentId: untaught.id, teacherId: fx.teacherB.id };
    await expect(assignStudentToTeacher(input)).resolves.toEqual({ status: 'assigned' });
    const made = await fx.service
      .from('teacher_student_links')
      .select('teacher_id, source, ended_at')
      .eq('student_id', untaught.id);
    expect(made.data).toEqual([{ teacher_id: fx.teacherB.id, source: 'manual', ended_at: null }]);
    expect(await getTeacherStudentIds(fx.teacherB.client, fx.teacherB.id)).toContain(untaught.id);
    const lesson = await scheduleAs(fx.teacherB.client, fx.teacherB.id, untaught.id);
    expect(lesson.error).toBeNull();

    await expect(assignStudentToTeacher(input)).resolves.toEqual({ status: 'already_active' });
    expect(await links(fx.teacherB.id, untaught.id)).toEqual({ active: 1, total: 1 });
  });

  it('two teachers, one collaboration ended: the other keeps the student, the former loses it', async () => {
    await actAs(admin);
    for (const teacher of [fx.teacherA, fx.teacherB]) {
      await expect(
        assignStudentToTeacher({ studentId: shared.id, teacherId: teacher.id })
      ).resolves.toEqual({ status: 'assigned' });
    }
    await expect(
      endCollaboration({ studentId: shared.id, teacherId: fx.teacherA.id })
    ).resolves.toEqual({});
    // Ending it again is harmless: nothing to end, the history row unchanged.
    await expect(
      endCollaboration({ studentId: shared.id, teacherId: fx.teacherA.id })
    ).resolves.toEqual({ error: 'No active collaboration with this student' });
    expect(await links(fx.teacherA.id, shared.id)).toEqual({ active: 0, total: 1 });

    expect(await getTeacherStudentIds(fx.teacherB.client, fx.teacherB.id)).toContain(shared.id);
    expect((await editAs(fx.teacherB.client, shared.id)).error).toBeNull();

    expect(await getTeacherStudentIds(fx.teacherA.client, fx.teacherA.id)).not.toContain(shared.id);
    expect((await editAs(fx.teacherA.client, shared.id)).error?.code).toBe('42501');
  });

  it('an admin resumes the ended collaboration: a new active row, the old one kept', async () => {
    await actAs(admin);
    await expect(
      assignStudentToTeacher({ studentId: shared.id, teacherId: fx.teacherA.id })
    ).resolves.toEqual({ status: 'assigned' });
    expect(await links(fx.teacherA.id, shared.id)).toEqual({ active: 1, total: 2 });
    expect(await getTeacherStudentIds(fx.teacherA.client, fx.teacherA.id)).toContain(shared.id);
    expect((await editAs(fx.teacherA.client, shared.id)).error).toBeNull();
  });

  it('the card lists the links of this student, newest first, and the active teachers by name', async () => {
    // Against the order the accounts were made in.
    const [nameA, nameB] = [`RLS Zofia ${tag}`, `RLS Adam ${tag}`];
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { full_name: nameA });
    await updateRow(fx.service, 'profiles', fx.teacherB.id, { full_name: nameB });
    const link = async (teacherId: string, teacherName: string, from: string, to?: string) => {
      const [createdAt, endedAt] = [from, to ?? null];
      const values = { teacher_id: teacherId, student_id: both.id, source: 'manual' };
      const row = { ...values, created_at: createdAt, ended_at: endedAt };
      const id = await seedRow(fx.service, 'teacher_student_links', row);
      return { id, teacherId, teacherName, createdAt, endedAt };
    };
    const withB = await link(fx.teacherB.id, nameB, '2026-03-01T10:00:00+00:00');
    const resumed = await link(fx.teacherA.id, nameA, '2026-04-01T10:00:00+00:00');
    const ended = await link(
      fx.teacherA.id,
      nameA,
      '2026-01-01T10:00:00+00:00',
      '2026-02-01T10:00:00+00:00'
    );
    const candidates = [fx.teacherA, fx.teacherB, inactiveTeacher, deletedTeacher, untaught, both];

    await actAs(admin);
    const db = await createClient();
    const card = await withOnlyRows(
      'profiles',
      candidates.map((person) => person.id),
      () => getStudentCollaborations(db, both.id)
    );

    expect(card).toEqual({
      links: [resumed, withB, ended],
      teachers: [
        { id: fx.teacherB.id, name: nameB },
        { id: fx.teacherA.id, name: nameA },
      ],
      loadFailed: false,
    });
  });
});
