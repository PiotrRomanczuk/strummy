'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';
import { notifyQuestionAnswered, notifyQuestionAsked } from '@/lib/services/theory-question-notify';
import {
  authorizeTheoryTarget,
  THEORY_NOT_ALLOWED,
  type TheoryActionFailure,
} from './theory-action-auth';

const log = createLogger('theory-questions');

const QuestionText = z.string().trim().min(1).max(2000);
const AnswerText = z.string().trim().min(1).max(4000);

/** Fixed texts the forms recognise (`theory-questions.helpers.ts` maps them to messages). */
const TOO_MANY = 'Too many questions waiting for an answer';
const INVALID = 'Invalid text';
const FAILED = 'Could not save';

function failure(code: string | undefined): TheoryActionFailure {
  if (code === '42501') return { error: THEORY_NOT_ALLOWED };
  if (code === 'TQ429') return { error: TOO_MANY };
  if (code === '22023') return { error: INVALID };
  return { error: FAILED };
}

/** The course page and its chapters, by route: no course id is taken from the client. */
function refreshCoursePages() {
  revalidatePath('/dashboard/theory/[courseId]', 'layout');
}

/**
 * The student asks a question under a chapter. The database checks that the
 * course is granted and the chapter open (`theory_ask_question`);
 * whoever answers them (`whoAnswers`) then gets a notice in the app.
 */
export async function askTheoryQuestion(
  lessonId: unknown,
  body: unknown
): Promise<{ questionId: string } | TheoryActionFailure> {
  const auth = await authorizeTheoryTarget(lessonId, 'student');
  if ('error' in auth) return auth;
  const text = QuestionText.safeParse(body);
  if (!text.success) return { error: INVALID };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_ask_question', {
    p_lesson_id: auth.targetId,
    p_body: text.data,
  });
  if (error || !data) {
    log.error('ask question failed', { code: error?.code });
    return failure(error?.code);
  }
  await notifyQuestionAsked(auth.targetId, data, auth.profileId);
  refreshCoursePages();
  return { questionId: data };
}

/**
 * Whoever runs the course for the student answers or corrects the answer.
 * The database checks it (`theory_answer_question`). The student
 * gets a notice in the app for the first answer only.
 */
export async function answerTheoryQuestion(
  questionId: unknown,
  answer: unknown
): Promise<{ isFirstAnswer: boolean } | TheoryActionFailure> {
  const auth = await authorizeTheoryTarget(questionId, 'staff');
  if ('error' in auth) return auth;
  const text = AnswerText.safeParse(answer);
  if (!text.success) return { error: INVALID };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_answer_question', {
    p_question_id: auth.targetId,
    p_answer: text.data,
  });
  if (error) {
    log.error('answer question failed', { code: error.code });
    return failure(error.code);
  }
  const isFirstAnswer = data === true;
  if (isFirstAnswer) await notifyQuestionAnswered(auth.targetId);
  refreshCoursePages();
  return { isFirstAnswer };
}
