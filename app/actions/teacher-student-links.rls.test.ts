/**
 * "End collaboration" — the real server action under real sessions (`actAs`),
 * on the dev stack (#1258).
 *
 * The action writes with the caller's client, so `teacher_student_links_update`
 * is the boundary; the mocked teacher-student-links.unit.test.ts cannot show
 * that a teacher who names another teacher's student, or another teacher
 * outright, ends nothing. The last case follows the link into a write path
 * that depends on it (#1261): once ended, the teacher can no longer assign
 * homework to that student.
 *
 * @see app/actions/teacher-student-links.ts
 * @see supabase/migrations/20261203130000_teacher_student_links.sql
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { createAssignmentAction } from './assignment-edit';
import { endCollaboration } from './teacher-student-links';

type Login = { email: string; password: string; id: string; userId: string };

describeIfRls('endCollaboration — a teacher ends only their own link, on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;

  const activeLink = async (teacherId: string, studentId: string) => {
    const { data } = await fx.service
      .from('teacher_student_links')
      .select('id')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .is('ended_at', null);
    return (data ?? []).length === 1;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    admin = await createRlsUser(fx.service, 'admin', `links-${tag}`, { is_development: false });
  }, 60_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('an anonymous caller is refused', async () => {
    actAsAnonymous();
    await expect(endCollaboration({ studentId: fx.studentA1.id })).resolves.toEqual({
      error: 'Unauthorized',
    });
    expect(await activeLink(fx.teacherA.id, fx.studentA1.id)).toBe(true);
  });

  it('a student cannot end their own collaboration', async () => {
    await actAs(fx.studentA1);
    await expect(endCollaboration({ studentId: fx.studentA1.id })).resolves.toEqual({
      error: 'Forbidden',
    });
    expect(await activeLink(fx.teacherA.id, fx.studentA1.id)).toBe(true);
  });

  it("teacher B ends nothing on teacher A's student — naming teacher A changes nothing", async () => {
    await actAs(fx.teacherB);
    const none = { error: 'No active collaboration with this student' };
    await expect(endCollaboration({ studentId: fx.studentA1.id })).resolves.toEqual(none);
    await expect(
      endCollaboration({ studentId: fx.studentA1.id, teacherId: fx.teacherA.id })
    ).resolves.toEqual(none);
    expect(await activeLink(fx.teacherA.id, fx.studentA1.id)).toBe(true);
    expect(await activeLink(fx.teacherB.id, fx.studentB1.id)).toBe(true);
  });

  it('an admin may end another teacher’s collaboration by naming the teacher', async () => {
    await actAs(admin);
    await expect(
      endCollaboration({ studentId: fx.studentB1.id, teacherId: fx.teacherB.id })
    ).resolves.toEqual({});
    expect(await activeLink(fx.teacherB.id, fx.studentB1.id)).toBe(false);
  });

  // The start is the database's time, and the database refuses an end before it. For a teacher it
  // writes the end itself; an admin's is stored as the app sends it.
  it('an admin ends one that has just begun, also when the clock of this server is behind', async () => {
    const pair = { studentId: fx.studentA1.id, teacherId: fx.teacherB.id };
    const { error } = await fx.service.rpc('ensure_teacher_student_link', {
      p_student_id: pair.studentId,
      p_teacher_id: pair.teacherId,
    });
    expect(error).toBeNull();
    await actAs(admin);
    jest.useFakeTimers({ now: Date.now() - 3_600_000, advanceTimers: true });
    try {
      await expect(endCollaboration(pair)).resolves.toEqual({});
    } finally {
      jest.useRealTimers();
    }
    expect(await activeLink(pair.teacherId, pair.studentId)).toBe(false);
  });

  it('teacher A ends their own; after that they can no longer assign homework to the student', async () => {
    await actAs(fx.teacherA);
    await expect(endCollaboration({ studentId: fx.studentA1.id })).resolves.toEqual({});
    expect(await activeLink(fx.teacherA.id, fx.studentA1.id)).toBe(false);

    await expect(
      createAssignmentAction({ studentId: fx.studentA1.id, title: 'RLS after the end' })
    ).resolves.toEqual({ error: 'not_your_student' });
    const { count } = await fx.service
      .from('assignments')
      .select('id', { count: 'exact', head: true })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentA1.id);
    expect(count).toBe(0);

    await expect(endCollaboration({ studentId: fx.studentA1.id })).resolves.toEqual({
      error: 'No active collaboration with this student',
    });
  });
});
