/**
 * What a saved lesson means for the student: cancelled, moved, or nothing to
 * tell. The same rules as the in-app notices of the lessons triggers
 * (20261224153910_lesson_change_notices.sql), for the e-mail.
 */

/** A lesson as the student knows it, or as it is now. */
export interface LessonState {
  status: string;
  scheduledAt: string;
}

export type LessonChange =
  | { type: 'lesson_cancelled'; templateData: { lessonAt: string } }
  | { type: 'lesson_rescheduled'; templateData: { oldAt: string; newAt: string } };

/** Types whose in-app notice the lessons triggers write: the pipeline only mails them. */
export const LESSON_CHANGE_TYPES: ReadonlySet<string> = new Set([
  'lesson_cancelled',
  'lesson_rescheduled',
]);

export const isSameTime = (a: string, b: string): boolean => Date.parse(a) === Date.parse(b);

const isAhead = (at: string, now: number): boolean => Date.parse(at) > now;

/** Null when there is nothing to tell: same time, a past lesson, a lesson that took place. */
export function lessonChange(
  known: LessonState,
  current: LessonState,
  now: number = Date.now()
): LessonChange | null {
  if (current.status === 'CANCELLED') {
    // The time the student knows, also when the same save moved the lesson.
    if (known.status === 'CANCELLED' || !isAhead(known.scheduledAt, now)) return null;
    return { type: 'lesson_cancelled', templateData: { lessonAt: known.scheduledAt } };
  }
  if (current.status !== 'SCHEDULED' || !isAhead(current.scheduledAt, now)) return null;
  if (isSameTime(known.scheduledAt, current.scheduledAt)) return null;
  return {
    type: 'lesson_rescheduled',
    templateData: { oldAt: known.scheduledAt, newAt: current.scheduledAt },
  };
}
