/**
 * Questions under a theory chapter through the app's own code, under real
 * sessions on the dev stack: the student's action asks and tells the course
 * author in the app, the author's action answers and tells the student once,
 * and the readers give each of them their side of the thread.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { answerTheoryQuestion, askTheoryQuestion } from '@/app/dashboard/theory/question-actions';

import { notifyQuestionAnswered, notifyQuestionAsked } from './theory-question-notify';
import { getCourseQuestions, getLessonQuestions } from './theory-questions';

jest.mock('server-only', () => ({}));

const MISSING = '00000000-0000-4000-8000-000000000000';

describeIfRls('theory chapter questions: actions, notices, readers', () => {
  let fx: TwoTeacherFixture;
  let courseId: string;
  let lessonId: string;
  let questionId: string;

  const notices = async (profileId: string) => {
    const { data, error } = await fx.service
      .from('in_app_notifications')
      .select('notification_type, body, action_url, entity_id')
      .eq('profile_id', profileId)
      .in('notification_type', ['theory_question_asked', 'theory_question_answered']);
    if (error) throw new Error(`read notices failed: ${error.message}`);
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const course = await fx.teacherA.client
      .from('theoretical_courses')
      .insert({ title: 'RLS question actions', created_by: fx.teacherA.id, is_published: true })
      .select('id')
      .single();
    if (course.error) throw new Error(`seed course failed: ${course.error.message}`);
    courseId = course.data.id;
    const lesson = await fx.teacherA.client
      .from('theoretical_lessons')
      .insert({
        course_id: courseId,
        title: 'RLS asked chapter',
        is_published: true,
        sort_order: 10,
      })
      .select('id')
      .single();
    if (lesson.error) throw new Error(`seed chapter failed: ${lesson.error.message}`);
    lessonId = lesson.data.id;
    const grant = await fx.teacherA.client
      .from('theoretical_course_access')
      .insert({ course_id: courseId, profile_id: fx.studentA1.id, granted_by: fx.teacherA.id });
    if (grant.error) throw new Error(`seed access failed: ${grant.error.message}`);
  }, 60_000);

  afterAll(async () => {
    // Questions cascade from the course; notices go with the seeded accounts.
    if (fx) {
      const { error } = await fx.service
        .from('theoretical_courses')
        .delete()
        .in('created_by', [fx.teacherA.id, fx.teacherB.id]);
      if (error) throw new Error(`theory question actions cleanup failed: ${error.message}`);
    }
    await fx?.cleanup();
  });

  it('a demo account is refused; a real one asks and the course author gets one notice', async () => {
    // Seeded accounts are development accounts: the demo guard stops their writes.
    await actAs(fx.studentA1);
    await expect(askTheoryQuestion(lessonId, 'demo')).resolves.toEqual({
      error: 'Not allowed',
    });
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }

    await actAs(fx.studentA1);
    const asked = await askTheoryQuestion(lessonId, 'How long should I practise this?');
    if ('error' in asked) throw new Error(asked.error);
    questionId = asked.questionId;

    const sent = await notices(fx.teacherA.id);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      notification_type: 'theory_question_asked',
      action_url: `/dashboard/theory/${courseId}#questions`,
      entity_id: questionId,
    });
    expect(sent[0].body).toContain('"RLS asked chapter"');
  });

  it('refuses a bad id, an empty text, a teacher asking and a student without access', async () => {
    await actAs(fx.studentA1);
    await expect(askTheoryQuestion('nope', 'x')).resolves.toEqual({
      error: 'Invalid id',
    });
    await expect(askTheoryQuestion(lessonId, '  ')).resolves.toEqual({
      error: 'Invalid text',
    });
    await expect(answerTheoryQuestion(questionId, 'mine')).resolves.toEqual({
      error: 'Not allowed',
    });
    await actAs(fx.teacherA);
    await expect(askTheoryQuestion(lessonId, 'x')).resolves.toEqual({
      error: 'Not allowed',
    });
    await actAs(fx.studentB1);
    await expect(askTheoryQuestion(lessonId, 'x')).resolves.toEqual({
      error: 'Not allowed',
    });
    expect(await notices(fx.teacherA.id)).toHaveLength(1);
  });

  it('readers: the student their thread, the author the course list, another teacher nothing', async () => {
    await actAs(fx.studentA1);
    const mine = await getLessonQuestions(lessonId);
    expect(mine.map((q) => q.id)).toEqual([questionId]);
    await expect(getLessonQuestions('not-a-uuid')).resolves.toEqual([]);

    await actAs(fx.teacherA);
    const list = await getCourseQuestions([lessonId]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: questionId, profile_id: fx.studentA1.id, answer: null });
    expect(list[0].student).not.toBeNull();
    await expect(getCourseQuestions([])).resolves.toEqual([]);
    await expect(getCourseQuestions(['not-a-uuid'])).resolves.toEqual([]);

    await actAs(fx.teacherB);
    await expect(getCourseQuestions([lessonId])).resolves.toEqual([]);
  });

  it('another teacher cannot answer; the author answers and the student is told once', async () => {
    await actAs(fx.teacherB);
    await expect(answerTheoryQuestion(questionId, 'not mine')).resolves.toEqual({
      error: 'Not allowed',
    });
    await actAs(fx.teacherA);
    await expect(answerTheoryQuestion(questionId, ' ')).resolves.toEqual({
      error: 'Invalid text',
    });
    await expect(answerTheoryQuestion(questionId, 'Ten minutes a day.')).resolves.toEqual({
      isFirstAnswer: true,
    });
    await expect(
      answerTheoryQuestion(questionId, 'Ten minutes a day, every day.')
    ).resolves.toEqual({ isFirstAnswer: false });

    const sent = await notices(fx.studentA1.id);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      notification_type: 'theory_question_answered',
      action_url: `/dashboard/theory/${courseId}/${lessonId}#questions`,
    });

    await actAs(fx.studentA1);
    const mine = await getLessonQuestions(lessonId);
    expect(mine[0].answer).toBe('Ten minutes a day, every day.');
  });

  it('a switched-off preference and an unreadable question send no notice', async () => {
    const off = await fx.service.from('notification_preferences').upsert(
      {
        profile_id: fx.teacherA.id,
        notification_type: 'theory_question_asked',
        enabled: false,
      },
      { onConflict: 'profile_id,notification_type' }
    );
    if (off.error) throw new Error(`seed preference failed: ${off.error.message}`);

    await actAs(fx.studentA1);
    await notifyQuestionAsked(lessonId, questionId, fx.studentA1.id);
    await notifyQuestionAsked(MISSING, questionId, fx.studentA1.id);
    expect(await notices(fx.teacherA.id)).toHaveLength(1);

    await actAs(fx.teacherB);
    await notifyQuestionAnswered(questionId);
    await notifyQuestionAnswered('not-a-uuid');
    expect(await notices(fx.studentA1.id)).toHaveLength(1);
  });

  it('a deactivated author gets no notice; once active again they do', async () => {
    const on = await fx.service
      .from('notification_preferences')
      .update({ enabled: true })
      .match({ profile_id: fx.teacherA.id, notification_type: 'theory_question_asked' });
    if (on.error) throw new Error(`seed preference failed: ${on.error.message}`);
    await actAs(fx.studentA1);
    const before = (await notices(fx.teacherA.id)).length;

    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_active: false });
    await notifyQuestionAsked(lessonId, questionId, fx.studentA1.id);
    expect(await notices(fx.teacherA.id)).toHaveLength(before);

    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_active: true });
    await notifyQuestionAsked(lessonId, questionId, fx.studentA1.id);
    expect(await notices(fx.teacherA.id)).toHaveLength(before + 1);
  });
});
