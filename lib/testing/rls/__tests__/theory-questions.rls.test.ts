/**
 * RLS-real coverage for questions under a theory chapter: `theoretical_lesson_questions`,
 * `theory_ask_question` and `theory_answer_question`
 * (`20261221140100_theory_lesson_questions.sql`, `20261223090000_theory_ask_question_lock.sql`).
 *
 *   - a student asks only under a chapter of a granted course that is open for them;
 *   - the table is never written directly;
 *   - a question is read by the student who asked and the course author, nobody else;
 *   - only the course author answers; the first answer is reported once.
 *
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { describeIfRls, seedTwoTeachers, type SeededUser, type TwoTeacherFixture } from '../index';

describeIfRls('theory chapter questions RLS', () => {
  let fx: TwoTeacherFixture;
  let courseId: string;
  const chapters: string[] = [];
  let questionId: string;

  const ask = (who: SeededUser, lessonId: string, body: string) =>
    who.client.rpc('theory_ask_question', { p_lesson_id: lessonId, p_body: body });
  const answer = (who: SeededUser, id: string, text: string) =>
    who.client.rpc('theory_answer_question', { p_question_id: id, p_answer: text });
  const visible = async (who: SeededUser) => {
    const { data, error } = await who.client
      .from('theoretical_lesson_questions')
      .select('id, answer')
      .in('lesson_id', chapters);
    if (error) throw new Error(`read questions failed: ${error.message}`);
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const course = await fx.teacherA.client
      .from('theoretical_courses')
      .insert({ title: 'RLS questions course', created_by: fx.teacherA.id, is_published: true })
      .select('id')
      .single();
    if (course.error) throw new Error(`seed course failed: ${course.error.message}`);
    courseId = course.data.id;
    for (const order of [10, 20]) {
      const lesson = await fx.teacherA.client
        .from('theoretical_lessons')
        .insert({
          course_id: courseId,
          title: `RLS questions chapter ${order}`,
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
  }, 60_000);

  afterAll(async () => {
    // Chapters, access and questions cascade from the course.
    if (fx) {
      const { error } = await fx.service
        .from('theoretical_courses')
        .delete()
        .in('created_by', [fx.teacherA.id, fx.teacherB.id]);
      if (error) throw new Error(`theory questions cleanup failed: ${error.message}`);
    }
    await fx?.cleanup();
  });

  it('a student asks under an open chapter of a granted course', async () => {
    const asked = await ask(fx.studentA1, chapters[0], '  Where does the thumb go?  ');
    expect(asked.error).toBeNull();
    questionId = asked.data as string;
    const row = await fx.service
      .from('theoretical_lesson_questions')
      .select('body, profile_id, answer')
      .eq('id', questionId)
      .single();
    expect(row.data).toEqual({
      body: 'Where does the thumb go?',
      profile_id: fx.studentA1.id,
      answer: null,
    });
  });

  it('nobody asks under a locked chapter, without access, or with an empty or oversized text', async () => {
    expect((await ask(fx.studentA1, chapters[1], 'locked')).error?.code).toBe('42501');
    expect((await ask(fx.studentB1, chapters[0], 'no access')).error?.code).toBe('42501');
    expect((await ask(fx.teacherB, chapters[0], 'another teacher')).error?.code).toBe('42501');
    expect((await ask(fx.studentA1, chapters[0], '   ')).error?.code).toBe('22023');
    expect((await ask(fx.studentA1, chapters[0], 'x'.repeat(2001))).error?.code).toBe('22023');
  });

  it('the table is not written directly by a student or by the author', async () => {
    const insert = await fx.studentA1.client
      .from('theoretical_lesson_questions')
      .insert({ lesson_id: chapters[0], profile_id: fx.studentA1.id, body: 'direct' });
    expect(insert.error).not.toBeNull();
    for (const who of [fx.studentA1, fx.teacherA]) {
      await who.client
        .from('theoretical_lesson_questions')
        .update({ answer: 'direct', answered_at: new Date().toISOString() })
        .eq('id', questionId);
      await who.client.from('theoretical_lesson_questions').delete().eq('id', questionId);
    }
    const row = await fx.service
      .from('theoretical_lesson_questions')
      .select('answer')
      .eq('id', questionId)
      .single();
    expect(row.data).toEqual({ answer: null });
  });

  it('a question is read by who asked and by the course author only', async () => {
    expect((await visible(fx.studentA1)).map((q) => q.id)).toEqual([questionId]);
    expect((await visible(fx.teacherA)).map((q) => q.id)).toEqual([questionId]);
    expect(await visible(fx.teacherB)).toEqual([]);
    expect(await visible(fx.studentB1)).toEqual([]);
  });

  it('only the course author answers; the first answer is reported once', async () => {
    expect((await answer(fx.teacherB, questionId, 'not mine')).error?.code).toBe('42501');
    expect((await answer(fx.studentA1, questionId, 'my own')).error?.code).toBe('42501');
    expect((await answer(fx.teacherA, questionId, '  ')).error?.code).toBe('22023');

    const first = await answer(fx.teacherA, questionId, 'Behind the neck.');
    expect(first.error).toBeNull();
    expect(first.data).toBe(true);
    const corrected = await answer(fx.teacherA, questionId, 'Behind the neck, opposite finger 2.');
    expect(corrected.data).toBe(false);

    expect(await visible(fx.studentA1)).toEqual([
      { id: questionId, answer: 'Behind the neck, opposite finger 2.' },
    ]);
    const row = await fx.service
      .from('theoretical_lesson_questions')
      .select('answered_by')
      .eq('id', questionId)
      .single();
    expect(row.data?.answered_by).toBe(fx.teacherA.id);
  });

  it("an unknown question looks like somebody else's", async () => {
    const missing = await answer(fx.teacherA, '00000000-0000-4000-8000-000000000000', 'x');
    expect(missing.error?.code).toBe('42501');
  });

  it('five questions under one chapter may wait for an answer, not six', async () => {
    for (let i = 0; i < 5; i += 1) {
      const asked = await ask(fx.studentA1, chapters[0], `waiting ${i}`);
      expect(asked.error).toBeNull();
    }
    expect((await ask(fx.studentA1, chapters[0], 'one too many')).error?.code).toBe('TQ429');
  });

  it('the limit holds for questions sent at the same moment', async () => {
    const cleared = await fx.service
      .from('theoretical_lesson_questions')
      .delete()
      .eq('lesson_id', chapters[0])
      .is('answer', null);
    expect(cleared.error).toBeNull();

    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) => ask(fx.studentA1, chapters[0], `at once ${i}`))
    );
    const codes = results.map((r) => r.error?.code ?? 'ok');
    expect(codes.filter((c) => c === 'ok')).toHaveLength(5);
    expect(codes.filter((c) => c === 'TQ429')).toHaveLength(7);
  });
});
