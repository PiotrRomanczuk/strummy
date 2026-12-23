'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';
import { notifyQuestionAnswered, notifyQuestionAsked } from '@/lib/services/theory-question-notify';
import {
  authorizeTheoryAction,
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

/**
 * The student asks a question under a chapter. The database checks that the
 * course is granted and the chapter open (`theory_ask_question`); the course
 * author then gets a notice in the app.
 */
export async function askTheoryQuestion(
  courseId: unknown,
  lessonId: unknown,
  body: unknown
): Promise<{ questionId: string } | TheoryActionFailure> {
  const auth = await authorizeTheoryAction(courseId, lessonId, 'student');
  if ('error' in auth) return auth;
  const text = QuestionText.safeParse(body);
  if (!text.success) return { error: INVALID };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_ask_question', {
    p_lesson_id: auth.ids.targetId,
    p_body: text.data,
  });
  if (error || !data) {
    log.error('ask question failed', { code: error?.code });
    return failure(error?.code);
  }
  await notifyQuestionAsked(auth.ids.targetId, data, auth.profileId);
  revalidatePath(`/dashboard/theory/${auth.ids.courseId}`);
  revalidatePath(`/dashboard/theory/${auth.ids.courseId}/${auth.ids.targetId}`);
  return { questionId: data };
}

/**
 * The course author (or an admin) answers a question or corrects the answer.
 * Ownership is checked in the database (`theory_answer_question`). The student
 * gets a notice in the app for the first answer only.
 */
export async function answerTheoryQuestion(
  courseId: unknown,
  questionId: unknown,
  answer: unknown
): Promise<{ isFirstAnswer: boolean } | TheoryActionFailure> {
  const auth = await authorizeTheoryAction(courseId, questionId, 'staff');
  if ('error' in auth) return auth;
  const text = AnswerText.safeParse(answer);
  if (!text.success) return { error: INVALID };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_answer_question', {
    p_question_id: auth.ids.targetId,
    p_answer: text.data,
  });
  if (error) {
    log.error('answer question failed', { code: error.code });
    return failure(error.code);
  }
  const isFirstAnswer = data === true;
  if (isFirstAnswer) await notifyQuestionAnswered(auth.ids.targetId);
  revalidatePath(`/dashboard/theory/${auth.ids.courseId}`, 'layout');
  return { isFirstAnswer };
}
