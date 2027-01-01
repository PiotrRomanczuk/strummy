import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';
import { createInAppNotification } from '@/lib/services/in-app-notification-service';
import {
  generateInAppContent,
  getPriorityForType,
} from '@/lib/services/notification-in-app-content';
import { acceptsNotification } from '@/lib/services/notification-service';
import type { NotificationType } from '@/types/notifications';

const log = createLogger('theory-questions');

/**
 * In-app notice for a question or an answer (owner decision 2026-12-21: in the
 * app only, never by e-mail — so this does not go through the mail pipeline).
 *
 * Call it only after the database accepted the write: the recipient is read
 * with the caller's own session, from rows that write just proved they may see.
 * The notice row itself is inserted by `createInAppNotification`, which uses
 * the admin client because nobody may insert notices for another person.
 */
async function notify(
  type: NotificationType,
  recipientId: string,
  questionId: string,
  data: Record<string, unknown>
): Promise<void> {
  if (!(await acceptsNotification(recipientId, type))) return;
  await createInAppNotification({
    type,
    recipientUserId: recipientId,
    ...generateInAppContent(type, data),
    entityType: 'theory_question',
    entityId: questionId,
    priority: getPriorityForType(type),
  });
}

async function chapterOf(lessonId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('theoretical_lessons')
    .select('title, course:theoretical_courses!inner(id, created_by)')
    .eq('id', lessonId)
    .maybeSingle();
  if (error) log.error('chapter lookup for a notice failed', { code: error.code });
  return data as unknown as {
    title: string;
    course: { id: string; created_by: string };
  } | null;
}

/** Tells the course author that the signed-in student asked under a chapter. */
export async function notifyQuestionAsked(
  lessonId: string,
  questionId: string,
  studentId: string
): Promise<void> {
  const chapter = await chapterOf(lessonId);
  if (!chapter || chapter.course.created_by === studentId) return;
  const supabase = await createClient();
  const { data: me } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', studentId)
    .maybeSingle();
  await notify('theory_question_asked', chapter.course.created_by, questionId, {
    studentName: me?.full_name ?? undefined,
    lessonTitle: chapter.title,
    courseId: chapter.course.id,
  });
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
