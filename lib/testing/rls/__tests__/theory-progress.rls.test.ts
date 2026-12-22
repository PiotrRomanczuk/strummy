/**
 * RLS-real coverage for chapter progress of a theory course: `theoretical_lesson_progress`, the
 * `theory_*` functions and the "open" condition of the student read policy on
 * `theoretical_lessons` (`20261221120000_theory_lesson_progress.sql`).
 *
 *   - a student reads the text of open chapters only; the outline lists locked ones by title;
 *   - progress is written only through the functions: finishing in order, the author opening
 *     the next chapter ahead of the order;
 *   - a chapter added before the student's position is open and closes nothing;
 *   - progress rows are visible to their student and the course author, not to another teacher.
 *
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { describeIfRls, seedTwoTeachers, type SeededUser, type TwoTeacherFixture } from '../index';

type OutlineRow = { lesson_id: string; title: string; is_open: boolean; has_row: boolean };

describeIfRls('theory chapter progress RLS', () => {
  let fx: TwoTeacherFixture;
  let courseId: string;
  const chapters: string[] = [];

  const outline = async (who: SeededUser) => {
    const { data, error } = await who.client.rpc('theory_course_outline', {
      p_course_id: courseId,
    });
    if (error) throw new Error(`outline failed: ${error.message}`);
    return data as OutlineRow[];
  };
  const readable = async (who: SeededUser) => {
    const { data } = await who.client
      .from('theoretical_lessons')
      .select('id')
      .eq('course_id', courseId);
    return (data ?? []).map((row) => row.id);
  };
  const addChapter = async (title: string, sortOrder: number, isPublished = true) => {
    const { data, error } = await fx.teacherA.client
      .from('theoretical_lessons')
      .insert({ course_id: courseId, title, is_published: isPublished, sort_order: sortOrder })
      .select('id')
      .single();
    if (error) throw new Error(`seed chapter failed: ${error.message}`);
    return data.id as string;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const course = await fx.teacherA.client
      .from('theoretical_courses')
      .insert({ title: 'RLS progress course', created_by: fx.teacherA.id, is_published: true })
      .select('id')
      .single();
    if (course.error) throw new Error(`seed course failed: ${course.error.message}`);
    courseId = course.data.id;
    for (const [i, title] of ['one', 'two', 'three'].entries()) {
      chapters.push(await addChapter(`RLS progress ${title}`, (i + 1) * 10));
    }
    await addChapter('RLS progress draft', 40, false);
    const grant = await fx.teacherA.client
      .from('theoretical_course_access')
      .insert({ course_id: courseId, profile_id: fx.studentA1.id, granted_by: fx.teacherA.id });
    if (grant.error) throw new Error(`seed access failed: ${grant.error.message}`);
  }, 60_000);

  afterAll(async () => {
    // Chapters, access and progress rows cascade from the course.
    if (fx) {
      const { error } = await fx.service
        .from('theoretical_courses')
        .delete()
        .in('created_by', [fx.teacherA.id, fx.teacherB.id]);
      if (error) throw new Error(`theory progress cleanup failed: ${error.message}`);
    }
    await fx?.cleanup();
  });

  it('a student starts with the first chapter open; the outline names the locked ones', async () => {
    expect(await readable(fx.studentA1)).toEqual([chapters[0]]);
    const rows = await outline(fx.studentA1);
    expect(rows.map((r) => r.is_open)).toEqual([true, false, false]);
    expect(rows.map((r) => r.title)).toContain('RLS progress three');
  });

  it('a student cannot write progress directly, finish a locked chapter or unlock one', async () => {
    const insert = await fx.studentA1.client
      .from('theoretical_lesson_progress')
      .insert({ lesson_id: chapters[2], profile_id: fx.studentA1.id });
    expect(insert.error).not.toBeNull();
    const locked = await fx.studentA1.client.rpc('theory_complete_lesson', {
      p_lesson_id: chapters[2],
    });
    expect(locked.error).not.toBeNull();
    const unlock = await fx.studentA1.client.rpc('theory_unlock_next_lesson', {
      p_course_id: courseId,
      p_profile_id: fx.studentA1.id,
    });
    expect(unlock.error).not.toBeNull();
    expect(await readable(fx.studentA1)).toEqual([chapters[0]]);
  });

  it('finishing a chapter opens the next one; undo and redo open nothing more', async () => {
    const done = await fx.studentA1.client.rpc('theory_complete_lesson', {
      p_lesson_id: chapters[0],
    });
    expect(done.error).toBeNull();
    expect(done.data).toBe(chapters[1]);

    await fx.studentA1.client.rpc('theory_uncomplete_lesson', { p_lesson_id: chapters[0] });
    await fx.studentA1.client.rpc('theory_complete_lesson', { p_lesson_id: chapters[0] });
    expect((await readable(fx.studentA1)).sort()).toEqual([chapters[0], chapters[1]].sort());
  });

  it('a student without access gets an empty outline and cannot finish a chapter', async () => {
    expect(await outline(fx.studentB1)).toEqual([]);
    const done = await fx.studentB1.client.rpc('theory_complete_lesson', {
      p_lesson_id: chapters[0],
    });
    expect(done.error).not.toBeNull();
  });

  it('the author opens the next chapter ahead of the order; another teacher cannot', async () => {
    const foreign = await fx.teacherB.client.rpc('theory_unlock_next_lesson', {
      p_course_id: courseId,
      p_profile_id: fx.studentA1.id,
    });
    expect(foreign.error).not.toBeNull();

    const own = await fx.teacherA.client.rpc('theory_unlock_next_lesson', {
      p_course_id: courseId,
      p_profile_id: fx.studentA1.id,
    });
    expect(own.error).toBeNull();
    expect(own.data).toBe(chapters[2]);
    expect(await readable(fx.studentA1)).toHaveLength(3);
  });

  it('progress rows are read by their student and the author, not by another teacher or student', async () => {
    const rows = (who: SeededUser) =>
      who.client.from('theoretical_lesson_progress').select('opened_by').in('lesson_id', chapters);
    const author = await rows(fx.teacherA);
    expect(author.data).toHaveLength(3);
    expect(author.data?.filter((r) => r.opened_by === fx.teacherA.id)).toHaveLength(1);
    expect((await rows(fx.studentA1)).data).toHaveLength(3);
    expect((await rows(fx.teacherB)).data).toEqual([]);
    expect((await rows(fx.studentB1)).data).toEqual([]);
  });

  it('the caller-scoped helpers answer for the caller; the internal ones are not callable', async () => {
    const isOpen = (who: SeededUser, lesson: string) =>
      who.client.rpc('theory_lesson_is_open', { p_lesson_id: lesson });
    expect((await isOpen(fx.studentA1, chapters[0])).data).toBe(true);
    // No row and not first in the course: closed for a student who never opened anything.
    expect((await isOpen(fx.studentB1, chapters[2])).data).toBe(false);

    const owner = (who: SeededUser) =>
      who.client.rpc('is_theory_lesson_course_owner', { p_lesson_id: chapters[0] });
    expect((await owner(fx.teacherA)).data).toBe(true);
    expect((await owner(fx.teacherB)).data).toBe(false);

    // These take any profile id, so no API role may call them.
    const target = { p_course_id: courseId, p_profile_id: fx.studentA1.id };
    for (const who of [fx.studentA1, fx.teacherA, fx.teacherB]) {
      const openFor = await who.client.rpc('theory_lesson_open_for', {
        p_lesson_id: chapters[0],
        p_profile_id: fx.studentA1.id,
      });
      expect(openFor.error).not.toBeNull();
      expect((await who.client.rpc('theory_course_granted_to', target)).error).not.toBeNull();
      expect((await who.client.rpc('theory_first_closed_lesson', target)).error).not.toBeNull();
    }
  });

  it('a chapter added before the student position is open and closes nothing', async () => {
    const inserted = await addChapter('RLS progress inserted', 15);
    const rows = await outline(fx.studentA1);
    const added = rows.find((r) => r.lesson_id === inserted);
    expect(added).toMatchObject({ is_open: true, has_row: false });
    expect(rows.every((r) => r.is_open)).toBe(true);
    expect(await readable(fx.studentA1)).toHaveLength(4);
  });
});
