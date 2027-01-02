/**
 * The theory chapters listed under a scale on the fretboard, read from the
 * real database. An author can read their own drafts, so for them the action
 * leaves drafts out itself; deleted rows are hidden by the database (policies
 * tl_select_teacher and tc_select_teacher).
 *
 * @see app/actions/theory-scale-chapters.ts
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
import { listTheoryChaptersForScale } from './theory-scale-chapters';

const board = (query: string) => `Tekst\n\n\`\`\`fretboard\n${query}\n\`\`\`\n`;
const MAJOR = board('?key=C&mode=scale&scale=major');

describeIfRls('listTheoryChaptersForScale', () => {
  let fx: TwoTeacherFixture;
  let openCourse: string;
  /** Every chapter this suite made: the dev stack has other courses too. */
  const chapterIds: string[] = [];

  const addCourse = (title: string, over: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'theoretical_courses', {
      title,
      created_by: fx.teacherA.id,
      is_published: true,
      ...over,
    });
  const addChapter = async (
    courseId: string,
    title: string,
    content: string,
    over: Record<string, unknown> = {}
  ) => {
    const id = await seedRow(fx.service, 'theoretical_lessons', {
      course_id: courseId,
      title,
      content,
      is_published: true,
      // No two chapters of a course share a place.
      sort_order: 100 + chapterIds.length,
      ...over,
    });
    chapterIds.push(id);
    return id;
  };
  const list = (scale: string) =>
    withOnlyRows('theoretical_lessons', chapterIds, () => listTheoryChaptersForScale(scale));
  const titles = async (scale: string) => (await list(scale)).map((chapter) => chapter.title);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    openCourse = await addCourse('RLS scales');
  }, 60_000);

  afterAll(async () => {
    await cleanUpAll(fx, [], async () => {
      // Chapters and access go with the course.
      const { error } = await fx.service
        .from('theoretical_courses')
        .delete()
        .eq('created_by', fx.teacherA.id);
      if (error) throw new Error(`theory courses cleanup failed: ${error.message}`);
    });
  });

  it('lists published chapters that show the scale; a student only those they were given', async () => {
    const deletedAt = new Date().toISOString();
    const shown = await addChapter(openCourse, 'Shown', MAJOR);
    await addChapter(openCourse, 'Other scale', board('?key=C&scale=major_pentatonic'));
    await addChapter(openCourse, 'Draft', MAJOR, { is_published: false });
    await addChapter(openCourse, 'Deleted', MAJOR, { deleted_at: deletedAt });
    await addChapter(await addCourse('RLS draft', { is_published: false }), 'In a draft', MAJOR);
    await addChapter(await addCourse('RLS gone', { deleted_at: deletedAt }), 'In a deleted', MAJOR);
    const link = {
      courseId: openCourse,
      lessonId: shown,
      title: 'Shown',
      courseTitle: 'RLS scales',
    };

    await actAs(fx.teacherA);
    await expect(list('major')).resolves.toEqual([link]);

    const access = { course_id: openCourse, profile_id: fx.studentA1.id };
    const { error } = await fx.service
      .from('theoretical_course_access')
      .insert({ ...access, granted_by: fx.teacherA.id });
    expect(error).toBeNull();
    await actAs(fx.studentA1);
    await expect(list('major')).resolves.toEqual([link]);
    await actAs(fx.studentB1);
    await expect(list('major')).resolves.toEqual([]);
  });

  it('lists the first five chapters in course order', async () => {
    for (const place of [6, 5, 4, 3, 2, 1]) {
      await addChapter(openCourse, `Dorian ${place}`, board('?scale=dorian'), {
        sort_order: place,
      });
    }
    await actAs(fx.teacherA);
    await expect(titles('dorian')).resolves.toEqual([1, 2, 3, 4, 5].map((n) => `Dorian ${n}`));
  });

  it('lists nothing for a scale the app does not know, even when a chapter names it', async () => {
    await addChapter(openCourse, 'Made up', board('?scale=made_up'));
    await actAs(fx.teacherA);
    await expect(listTheoryChaptersForScale('made_up')).resolves.toEqual([]);
  });

  it('answers a signed-out visitor with nothing and does not read the chapters', async () => {
    actAsAnonymous();
    await expect(listTheoryChaptersForScale('major')).resolves.toEqual([]);
    await expect(list('major')).rejects.toThrow('no read of theoretical_lessons was made');
  });

  it('lists nothing when the chapters cannot be read', async () => {
    await actAs(fx.teacherA);
    await expect(
      withFailingRequest({ table: 'theoretical_lessons' }, () =>
        listTheoryChaptersForScale('major')
      )
    ).resolves.toEqual([]);
  });
});
