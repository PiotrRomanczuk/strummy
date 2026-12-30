import { createAssignmentAction, type AssignmentFormValues } from '@/app/actions/assignment-edit';
import type { AssignmentActionError } from '@/lib/services/assignment-action-errors';

const BORROWED_TITLE_MAX = 120;

/**
 * A title taken from the song or from the first line of the task, shortened to
 * fit a list row. Counted in whole characters, so an emoji at the limit is not
 * cut in half. A typed title is never shortened.
 */
export const borrowedTitle = (text: string): string =>
  Array.from(text.trim().split('\n')[0]).slice(0, BORROWED_TITLE_MAX).join('').trim();

type SendResult = {
  /** Everyone who has the homework now, in sending order. */
  sent: { studentId: string; assignmentId: string }[];
  /** Why sending stopped; absent when everyone got it. */
  error?: AssignmentActionError;
};

/** The lesson the form was opened from, and its student. */
export type HomeworkLesson = { id: string; studentId: string };

/**
 * One assignment per student, one after another, so a failure stops the batch.
 * The result names everyone who already has theirs: the form must not offer
 * them again, or a retry gives them the same homework twice. A call that never
 * reaches the server (offline, 500) is a failure like a refusal.
 *
 * Only the lesson's own student gets homework on that lesson; anyone added in
 * the form gets the same homework without it.
 */
export async function sendToStudents(
  values: Omit<AssignmentFormValues, 'studentId'>,
  studentIds: string[],
  lesson?: HomeworkLesson
): Promise<SendResult> {
  const sent: SendResult['sent'] = [];
  for (const studentId of studentIds) {
    const lessonId = lesson?.studentId === studentId ? lesson.id : undefined;
    const created = await createAssignmentAction({ ...values, studentId, lessonId }).catch(
      () => null
    );
    if (!created || 'error' in created) return { sent, error: created?.error ?? 'failed' };
    sent.push({ studentId, assignmentId: created.assignmentId });
  }
  return { sent };
}
