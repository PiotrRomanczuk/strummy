/**
 * Deleting a theory course and a chapter
 * (`20261231231000_theory_delete_course_and_chapter.sql`): the author and an
 * admin only, through the actions the screens call and the functions behind them.
 */
import '@/tests/helpers/no-log-persist';

import {
  deleteTheoryCourse,
  deleteTheoryLesson,
  getTheoryCourse,
  getTheoryCourses,
} from '@/app/dashboard/theory/actions';
import { getCourseOutline } from '@/lib/services/theory-progress';
import { createClient } from '@supabase/supabase-js';
import { readRlsEnv } from './env';
import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

jest.mock('server-only', () => ({}));

describeIfRls('deleting theory courses and chapters', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let courseId: string;
  let chapters: string[];

  const deleteCourse = (who: SeededUser, id = courseId) =>
    who.client.rpc('theory_delete_course', { p_course_id: id });
  const deleteLesson = (who: SeededUser, id = chapters[0]) =>
    who.client.rpc('theory_delete_lesson', { p_lesson_id: id });
  /** Titles that are not deleted, whoever may read them. */
  const live = async (table: 'theoretical_courses' | 'theoretical_lessons', ids: string[]) => {
    const { data, error } = await fx.service
      .from(table)
      .select('id')
      .in('id', ids)
      .is('deleted_at', null);
    if (error) throw new Error(error.message);
    return data.map((row) => row.id).sort();
  };
  const readChapters = async (who: SeededUser) => {
    const { data, error } = await who.client
      .from('theoretical_lessons')
      .select('id')
      .eq('course_id', courseId);
    if (error) throw new Error(error.message);
    return data.map((row) => row.id);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture accounts are demo accounts, whose writes the actions refuse.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createSignedInRlsUser(fx.service, 'admin', `theory-delete-${rlsRunId()}`, {
      is_development: false,
    });
  }, 60_000);

  // A published course of teacher A with two chapters, given to student A1.
  beforeEach(async () => {
    courseId = await seedRow(fx.service, 'theoretical_courses', {
      title: 'RLS theory delete',
      created_by: fx.teacherA.id,
      is_published: true,
    });
    chapters = [];
    for (const sort_order of [1, 2]) {
      const title = `RLS chapter ${sort_order}`;
      const row = { course_id: courseId, sort_order, title, is_published: true };
      chapters.push(await seedRow(fx.service, 'theoretical_lessons', row));
    }
    await seedRow(fx.service, 'theoretical_course_access', {
      course_id: courseId,
      profile_id: fx.studentA1.id,
      granted_by: fx.teacherA.id,
    });
  });

  // Chapters and access go with the course.
  afterEach(async () => {
    const { error } = await fx.service.from('theoretical_courses').delete().eq('id', courseId);
    if (error) throw new Error(`theory delete cleanup failed: ${error.message}`);
  });

  afterAll(async () => {
    if (!fx) return;
    const removed = admin ? await fx.service.auth.admin.deleteUser(admin.userId) : { error: null };
    await fx.cleanup();
    if (removed.error) throw new Error('theory delete cleanup failed');
  }, 60_000);

  it('the author deletes a chapter; the other one opens for the student', async () => {
    await actAs(fx.teacherA);
    expect(await deleteTheoryLesson(chapters[0], courseId)).toEqual({ success: true });
    expect(await getTheoryCourse(courseId)).toMatchObject({ lessons: [{ id: chapters[1] }] });

    await actAs(fx.studentA1);
    expect(await getCourseOutline(courseId)).toMatchObject([
      { lesson_id: chapters[1], is_open: true },
    ]);
    expect(await readChapters(fx.studentA1)).toEqual([chapters[1]]);
  });

  it('the author deletes a course: it leaves every list, its chapters with it', async () => {
    expect(await readChapters(fx.studentA1)).toEqual([chapters[0]]);
    await actAs(fx.teacherA);
    expect(await deleteTheoryCourse(courseId)).toEqual({ success: true });

    for (const who of [fx.teacherA, admin, fx.studentA1]) {
      await actAs(who);
      expect((await getTheoryCourses()).map((course) => course.id)).not.toContain(courseId);
      expect(await readChapters(who)).toEqual([]);
    }
    expect(await live('theoretical_courses', [courseId])).toEqual([]);
    expect(await live('theoretical_lessons', chapters)).toEqual([]);
  });

  it('an admin deletes what somebody else wrote', async () => {
    expect(await deleteLesson(admin)).toMatchObject({ data: true, error: null });
    expect(await deleteCourse(admin)).toMatchObject({ data: true, error: null });
    expect(await live('theoretical_courses', [courseId])).toEqual([]);
  });

  it('another teacher and a student delete nothing', async () => {
    for (const who of [fx.teacherB, fx.studentA1]) {
      expect(await deleteLesson(who)).toMatchObject({ data: false, error: null });
      expect(await deleteCourse(who)).toMatchObject({ data: false, error: null });
    }
    expect(await live('theoretical_courses', [courseId])).toEqual([courseId]);
    expect(await live('theoretical_lessons', chapters)).toEqual([...chapters].sort());
  });

  it('an author who is no longer a teacher deletes nothing', async () => {
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_teacher: false });
    try {
      expect(await deleteLesson(fx.teacherA)).toMatchObject({ data: false, error: null });
      expect(await deleteCourse(fx.teacherA)).toMatchObject({ data: false, error: null });
    } finally {
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_teacher: true });
    }
    expect(await live('theoretical_courses', [courseId])).toEqual([courseId]);
  });

  it('nobody signed out may call either function', async () => {
    const env = readRlsEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const course = await anon.rpc('theory_delete_course', { p_course_id: courseId });
    const lesson = await anon.rpc('theory_delete_lesson', { p_lesson_id: chapters[0] });
    expect([course.error?.code, lesson.error?.code]).toEqual(['42501', '42501']);
  });

  it('deleting twice, or an unknown id, says that nothing was deleted', async () => {
    expect(await deleteLesson(fx.teacherA)).toMatchObject({ data: true });
    expect(await deleteLesson(fx.teacherA)).toMatchObject({ data: false, error: null });
    expect(await deleteCourse(fx.teacherA)).toMatchObject({ data: true });
    expect(await deleteCourse(fx.teacherA)).toMatchObject({ data: false, error: null });
    const unknown = crypto.randomUUID();
    expect(await deleteCourse(admin, unknown)).toMatchObject({ data: false, error: null });
    expect(await deleteLesson(admin, unknown)).toMatchObject({ data: false, error: null });
  });
});
