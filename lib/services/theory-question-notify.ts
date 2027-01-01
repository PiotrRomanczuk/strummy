import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';
import { activeTeachersOf, ownName, sendInAppNotice } from '@/lib/services/in-app-notice';
import type { NotificationType } from '@/types/notifications';

const log = createLogger('theory-questions');

/**
 * In-app notice for a question or an answer (owner decision 2026-12-21: in the
 * app only, never by e-mail). Call it only after the database accepted the
 * write: the recipient is read with the caller's own session, from rows that
 * write just proved they may see.
 */
const notify = (
  type: NotificationType,
  recipientId: string,
  questionId: string,
  values: Record<string, unknown>
): Promise<void> =>
  sendInAppNotice({
    type,
    recipientId,
    entity: { type: 'theory_question', id: questionId },
    values,
  });

async function chapterOf(lessonId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('theoretical_lessons')
    .select('title, course:theoretical_courses!inner(id, created_by, is_starter)')
    .eq('id', lessonId)
    .maybeSingle();
  if (error) log.error('chapter lookup for a notice failed', { code: error.code });
  return data as unknown as {
    title: string;
    course: { id: string; created_by: string; is_starter: boolean };
  } | null;
}

/**
 * Who answers the signed-in student: the author, and under the starter course the
 * teachers who teach the student now. The author again when there is nobody.
 */
async function whoAnswers(
  course: { created_by: string; is_starter: boolean },
  studentId: string
): Promise<string[]> {
  if (!course.is_starter) return [course.created_by];
  const teachers = await activeTeachersOf(studentId);
  return teachers.length > 0 ? teachers : [course.created_by];
}

/** Tells whoever answers the signed-in student that they asked under a chapter. */
export async function notifyQuestionAsked(
  lessonId: string,
  questionId: string,
  studentId: string
): Promise<void> {
  const chapter = await chapterOf(lessonId);
  if (!chapter) return;
  const recipients = await whoAnswers(chapter.course, studentId);
  const content = {
    studentName: await ownName(studentId),
    lessonTitle: chapter.title,
    courseId: chapter.course.id,
  };
  for (const recipient of recipients.filter((id) => id !== studentId)) {
    await notify('theory_question_asked', recipient, questionId, content);
  }
}

/** Tells the student that their question has an answer. */
export async function notifyQuestionAnswered(questionId: string): Promise<void> {
  const supabase = await createClient();
  const { data: question, error } = await supabase
    .from('theoretical_lesson_questions')
    .select('profile_id, lesson_id')
    .eq('id', questionId)
    .maybeSingle();
  if (error) log.error('question lookup for a notice failed', { code: error.code });
  if (!question) return;
  const chapter = await chapterOf(question.lesson_id);
  if (!chapter) return;
  await notify('theory_question_answered', question.profile_id, questionId, {
    lessonTitle: chapter.title,
    courseId: chapter.course.id,
    lessonId: question.lesson_id,
  });
}
