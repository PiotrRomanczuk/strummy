/**
 * The readers behind the theory course page and the chapter reader, under real
 * sessions on the dev stack: a student gets the outline of a granted course
 * with the state of each chapter, the author gets their students' progress
 * rows, and nobody else gets either.
 */
import '@/tests/helpers/no-log-persist';

import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { getCourseOutline, getProgressRows, withPublishedChapterCounts } from './theory-progress';

jest.mock('server-only', () => ({}));

describeIfRls('theory progress readers', () => {
  let fx: TwoTeacherFixture;
  let courseId: string;
  const chapters: string[] = [];

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const course = await fx.teacherA.client
      .from('theoretical_courses')
      .insert({ title: 'RLS progress readers', created_by: fx.teacherA.id, is_published: true })
      .select('id')
      .single();
    if (course.error) throw new Error(`seed course failed: ${course.error.message}`);
    courseId = course.data.id;
    for (const order of [10, 20]) {
      const lesson = await fx.teacherA.client
        .from('theoretical_lessons')
        .insert({
          course_id: courseId,
          title: `RLS reader chapter ${order}`,
          is_published: true,
          sort_order: order,
        })
        .select('id')
        .single();
      if (lesson.error) throw new Error(`seed chapter failed: ${lesson.error.message}`);
      chapters.push(lesson.data.id);
    }
    const grant = await fx.teacherA.client
      .from('theoretical_course_access')
      .insert({ course_id: courseId, profile_id: fx.studentA1.id, granted_by: fx.teacherA.id });
    if (grant.error) throw new Error(`seed access failed: ${grant.error.message}`);
    const done = await fx.studentA1.client.rpc('theory_complete_lesson', {
      p_lesson_id: chapters[0],
    });
    if (done.error) throw new Error(`seed progress failed: ${done.error.message}`);
  }, 60_000);

  afterAll(async () => {
    // Chapters, access and progress rows cascade from the course.
    if (fx) {
      const { error } = await fx.service
        .from('theoretical_courses')
        .delete()
        .in('created_by', [fx.teacherA.id, fx.teacherB.id]);
      if (error) throw new Error(`theory readers cleanup failed: ${error.message}`);
    }
    await fx?.cleanup();
  });

  it('gives the student the outline of a granted course with each chapter state', async () => {
    await actAs(fx.studentA1);
    const outline = await getCourseOutline(courseId);
    expect(outline.map((row) => row.lesson_id)).toEqual(chapters);
    expect(outline[0]).toMatchObject({ is_open: true, has_row: true });
    expect(outline[0].completed_at).not.toBeNull();
    expect(outline[1]).toMatchObject({ is_open: true, has_row: true, completed_at: null });
  });

  it('takes the count from the outline, and leaves an unreadable course as it was', async () => {
    const listed = [
      { id: courseId, lesson_count: 1 },
      { id: 'not-a-uuid', lesson_count: 3 },
    ];
    await actAs(fx.studentA1);
    await expect(withPublishedChapterCounts(listed)).resolves.toEqual([
      { id: courseId, lesson_count: 2 },
      { id: 'not-a-uuid', lesson_count: 3 },
    ]);
  });

  it('gives a student without access, and a malformed id, an empty outline', async () => {
    await actAs(fx.studentB1);
    await expect(getCourseOutline(courseId)).resolves.toEqual([]);
    await expect(getCourseOutline('not-a-uuid')).resolves.toEqual([]);
  });

  it("gives the author their student's progress rows, and another teacher none", async () => {
    await actAs(fx.teacherA);
    const rows = await getProgressRows(chapters);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.profile_id === fx.studentA1.id)).toBe(true);
    expect(rows.filter((row) => row.completed_at !== null)).toHaveLength(1);

    await actAs(fx.teacherB);
    await expect(getProgressRows(chapters)).resolves.toEqual([]);
  });

  it('reads nothing for no chapters or a malformed id', async () => {
    await actAs(fx.teacherA);
    await expect(getProgressRows([])).resolves.toEqual([]);
    await expect(getProgressRows(['not-a-uuid'])).resolves.toEqual([]);
  });
});
