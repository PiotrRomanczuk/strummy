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
 * teachers who teach the student now. The author again when there is nobody: a
 * link outlives a teacher's deactivated account, so the account is checked too.
 */
async function whoAnswers(
  course: { created_by: string; is_starter: boolean },
  studentId: string
): Promise<string[]> {
  if (!course.is_starter) return [course.created_by];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('teacher_students')
    .select('teacher_id')
    .eq('student_id', studentId);
  const linked = (data ?? []).map((row) => row.teacher_id).filter((id) => id !== null);
  const active = await supabase
    .from('profiles')
    .select('id')
    .in('id', linked)
    .eq('is_active', true)
    .is('deleted_at', null)
    .or('is_teacher.eq.true,is_admin.eq.true');
  const failure = error ?? active.error;
  if (failure) log.error('teacher lookup for a notice failed', { code: failure.code });
  const teachers = (active.data ?? []).map((teacher) => teacher.id);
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
  const supabase = await createClient();
  const { data: me } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', studentId)
    .maybeSingle();
  const content = {
    studentName: me?.full_name ?? undefined,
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
