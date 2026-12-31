/**
 * The student's course list counts locked chapters too.
 *
 * Editing a course and a chapter through the real actions: an optional text the
 * author empties is really gone, and the rest of the row stays.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getCourseOutline, withPublishedChapterCounts } from '@/lib/services/theory-progress';

import {
  createTheoryCourse,
  createTheoryLesson,
  deleteTheoryCourse,
  deleteTheoryLesson,
  getTheoryCourse,
  getTheoryCourses,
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

  it('throws a fixed text when the courses cannot be read, instead of an empty list', async () => {
    await actAs(fx.teacherA);
    const realFetch = global.fetch;
    const network = jest
      .spyOn(global, 'fetch')
      .mockImplementation(async (input, init) =>
        String(input).includes('/rest/v1/theoretical_courses')
          ? new Response('{"message":"permission denied for x","code":"42501"}', { status: 403 })
          : realFetch(input, init)
      );
    try {
      await expect(getTheoryCourses()).rejects.toThrow(
        new Error('Failed to load the theory courses')
      );
    } finally {
      network.mockRestore();
    }
  });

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
      error: 'No access to revoke',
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
    const refused = { success: false };
    const notTheAuthor = { ...refused, error: 'Only the author can change this course' };
    expect(await updateTheoryCourse(courseId, { ...course, ...renamed })).toEqual(notTheAuthor);
    expect(await updateTheoryLesson(lessonId, courseId, { ...chapter, ...renamed })).toEqual(
      notTheAuthor
    );
    expect(await deleteTheoryLesson(lessonId, courseId)).toEqual(notTheAuthor);
    expect(await deleteTheoryCourse(courseId)).toEqual(notTheAuthor);
    expect(await createTheoryLesson(courseId, chapter)).toMatchObject(refused);
    expect(await grantCourseAccess(courseId, [fx.studentB1.id])).toMatchObject(refused);
    expect(await getTheoryCourse(courseId)).toMatchObject({
      title: 'RLS theory of A',
      lessons: [{ id: lessonId, title: 'RLS chapter of A' }],
    });
  });
});
