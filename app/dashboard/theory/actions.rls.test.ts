/**
 * The student's course list counts locked chapters too.
 *
 * Editing a course and a chapter through the real actions: an optional text the
 * author empties is really gone, and the rest of the row stays.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createClient } from '@supabase/supabase-js';
import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getCourseReaders, isPublishedCourse } from '@/lib/services/theory-course-students';
import { getCourseOutline, withPublishedChapterCounts } from '@/lib/services/theory-progress';

import {
  createTheoryCourse,
  createTheoryLesson,
  deleteTheoryCourse,
  deleteTheoryLesson,
  getTheoryCourse,
  getTheoryCourses,
  getTheoryLesson,
  getCourseAccess,
  grantCourseAccess,
  revokeCourseAccess,
  updateTheoryCourse,
  updateTheoryLesson,
} from './actions';

describeIfRls('theory actions', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the actions refuse.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
  }, 60_000);

  afterAll(async () => {
    if (fx) {
      // Chapters go with the course.
      const { error } = await fx.service
        .from('theoretical_courses')
        .delete()
        .eq('created_by', fx.teacherA.id);
      if (error) throw new Error(`theory actions cleanup failed: ${error.message}`);
    }
    await fx?.cleanup();
  });

  it('clears the description of a course and the summary of a chapter', async () => {
    await actAs(fx.teacherA);
    const course = { title: 'RLS theory edit', level: 'beginner', is_published: false };
    const created = await createTheoryCourse({ ...course, description: 'Stary opis' });
    const courseId = (created as { courseId: string }).courseId;
    const chapter = { title: 'RLS chapter', content: 'Treść', is_published: false };
    const added = await createTheoryLesson(courseId, { ...chapter, excerpt: 'Stara zajawka' });
    const lessonId = (added as { lessonId: string }).lessonId;
    expect(await getTheoryCourse(courseId)).toMatchObject({
      description: 'Stary opis',
      lessons: [{ id: lessonId, excerpt: 'Stara zajawka' }],
    });

    // The forms send an emptied field as undefined.
    expect(await updateTheoryCourse(courseId, { ...course, description: undefined })).toEqual({
      success: true,
    });
    expect(
      await updateTheoryLesson(lessonId, courseId, { ...chapter, excerpt: undefined })
    ).toEqual({ success: true });

    expect(await getTheoryCourse(courseId)).toMatchObject({
      title: 'RLS theory edit',
      description: null,
      lessons: [{ id: lessonId, title: 'RLS chapter', excerpt: null }],
    });
  });

  it('counts every published chapter for a student who has opened only the first', async () => {
    await actAs(fx.teacherA);
    const created = await createTheoryCourse({ title: 'RLS theory count', is_published: true });
    const courseId = (created as { courseId: string }).courseId;
    for (const title of ['Pierwszy', 'Drugi', 'Trzeci']) {
      await createTheoryLesson(courseId, { title, content: 'Treść', is_published: true });
    }
    await createTheoryLesson(courseId, { title: 'Szkic', content: 'Treść', is_published: false });
    expect(await grantCourseAccess(courseId, [fx.studentA1.id])).toEqual({ success: true });

    await actAs(fx.studentA1);
    const outline = await getCourseOutline(courseId);
    expect(outline.map((chapter) => chapter.is_open)).toEqual([true, false, false]);
    const listed = (await getTheoryCourses()).filter((course) => course.id === courseId);
    expect(listed.map((course) => course.lesson_count)).toEqual([1]);
    const [shown] = await withPublishedChapterCounts(listed);
    expect(shown.lesson_count).toBe(3);
  });

  it('giving a course again changes nothing; taking it twice says there is nothing to take', async () => {
    await actAs(fx.teacherA);
    const created = await createTheoryCourse({ title: 'RLS theory access', is_published: true });
    const courseId = (created as { courseId: string }).courseId;
    expect(await grantCourseAccess(courseId, [fx.studentA1.id])).toEqual({ success: true });
    const [first] = await getCourseAccess(courseId);
    expect(await grantCourseAccess(courseId, [fx.studentA1.id])).toEqual({ success: true });
    expect(await getCourseAccess(courseId)).toEqual([first]);

    expect(await revokeCourseAccess(courseId, fx.studentA1.id)).toEqual({ success: true });
    expect(await getCourseAccess(courseId)).toEqual([]);
    expect(await revokeCourseAccess(courseId, fx.studentA1.id)).toEqual({
      success: false,
      error: 'not_found',
    });
  });

  it("another teacher's save is refused and says so", async () => {
    await updateRow(fx.service, 'profiles', fx.teacherB.id, { is_development: false });
    await actAs(fx.teacherA);
    const course = { title: 'RLS theory of A', level: 'beginner', is_published: true };
    const created = await createTheoryCourse(course);
    const courseId = (created as { courseId: string }).courseId;
    const chapter = { title: 'RLS chapter of A', content: 'Treść', is_published: true };
    const added = await createTheoryLesson(courseId, chapter);
    const lessonId = (added as { lessonId: string }).lessonId;

    await actAs(fx.teacherB);
    const renamed = { title: 'changed title' };
    const notTheAuthor = { success: false, error: 'forbidden' };
    expect(await updateTheoryCourse(courseId, { ...course, ...renamed })).toEqual(notTheAuthor);
    expect(await updateTheoryLesson(lessonId, courseId, { ...chapter, ...renamed })).toEqual(
      notTheAuthor
    );
    expect(await deleteTheoryLesson(lessonId, courseId)).toEqual(notTheAuthor);
    expect(await deleteTheoryCourse(courseId)).toEqual(notTheAuthor);
    expect(await createTheoryLesson(courseId, chapter)).toEqual(notTheAuthor);
    expect(await grantCourseAccess(courseId, [fx.studentB1.id])).toEqual(notTheAuthor);
    expect(await getTheoryCourse(courseId)).toMatchObject({
      title: 'RLS theory of A',
      lessons: [{ id: lessonId, title: 'RLS chapter of A' }],
    });
  });

  it('a database error becomes a code, without its message', async () => {
    await actAs(fx.teacherA);
    const created = await createTheoryCourse({ title: 'RLS theory unknown student' });
    const courseId = (created as { courseId: string }).courseId;
    // Nobody has this id: the foreign key refuses the row.
    expect(await grantCourseAccess(courseId, [crypto.randomUUID()])).toEqual({
      success: false,
      error: 'unknown',
    });
  });

  it('a course that was not given is told apart from one that is not there', async () => {
    await actAs(fx.teacherA);
    const make = async (is_published: boolean) => {
      const created = await createTheoryCourse({ title: 'RLS theory reach', is_published });
      return (created as { courseId: string }).courseId;
    };
    const [published, draft, deleted] = [await make(true), await make(false), await make(true)];
    expect(await deleteTheoryCourse(deleted)).toEqual({ success: true });

    await actAs(fx.studentA1);
    expect(await getTheoryCourse(published)).toBeNull();
    expect(await isPublishedCourse(published)).toBe(true);
    for (const id of [draft, deleted, crypto.randomUUID(), 'not-an-id']) {
      expect(await getTheoryCourse(id)).toBeNull();
      expect(await isPublishedCourse(id)).toBe(false);
    }
    actAsAnonymous();
    expect(await isPublishedCourse(published)).toBe(false);

    // The function itself: a yes or no for any account, no call without one.
    const ask = { p_course_id: published };
    for (const who of [fx.studentA1, fx.studentB1, fx.teacherB]) {
      expect(await who.client.rpc('theory_course_is_published', ask)).toMatchObject({
        data: true,
        error: null,
      });
    }
    const env = readRlsEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    expect((await anon.rpc('theory_course_is_published', ask)).error?.code).toBe('42501');
  });

  it('the author reads who has each course, another teacher does not', async () => {
    await actAs(fx.teacherA);
    const make = async () => {
      const created = await createTheoryCourse({ title: 'RLS theory readers', is_published: true });
      return (created as { courseId: string }).courseId;
    };
    const [given, empty] = [await make(), await make()];
    expect(await grantCourseAccess(given, [fx.studentA1.id])).toEqual({ success: true });
    expect(await getCourseReaders([given, empty])).toEqual(
      new Map([
        [given, [fx.studentA1.id]],
        [empty, []],
      ])
    );
    await actAs(fx.teacherB);
    expect((await getCourseReaders([given]))?.get(given)).toEqual([]);
  });

  it('a failed read is an error, not an empty list and not "no such course"', async () => {
    await actAs(fx.teacherA);
    const id = crypto.randomUUID();
    const failure = { code: '57014', message: 'raw text', details: null, hint: null };
    const down = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json(failure, { status: 500 }));
    try {
      await expect(getTheoryCourses()).rejects.toThrow('Could not load the theory courses');
      await expect(getTheoryCourse(id)).rejects.toThrow('Could not load the theory course');
      await expect(getTheoryLesson(id)).rejects.toThrow('Could not load the theory chapter');
      expect(await getCourseReaders([id])).toBeNull();
    } finally {
      down.mockRestore();
    }
    await expect(getTheoryCourses()).resolves.toEqual(expect.any(Array));
    await expect(getTheoryCourse(id)).resolves.toBeNull();
    await expect(getTheoryLesson(id)).resolves.toBeNull();
  });
});
