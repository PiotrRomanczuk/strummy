/**
 * What a saved lesson means for the student: cancelled, moved, or nothing to
 * tell. The same rules as the in-app notices of the lessons triggers
 * (20261224153910_lesson_change_notices.sql), for the e-mail. One thing is told
 * by e-mail only: a cancelled lesson that takes place after all, at the same time.
 */

/** A lesson as the student knows it, or as it is now. */
export interface LessonState {
  status: string;
  scheduledAt: string;
}

interface RescheduledTimes {
  oldAt: string;
  newAt: string;
  /** Planned again for the time it was cancelled at: the mail says it takes place. */
  isRestored?: true;
}

export type LessonChange =
  | { type: 'lesson_cancelled'; templateData: { lessonAt: string } }
  | { type: 'lesson_rescheduled'; templateData: RescheduledTimes };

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
  const times = { oldAt: known.scheduledAt, newAt: current.scheduledAt };
  if (!isSameTime(times.oldAt, times.newAt)) {
    return { type: 'lesson_rescheduled', templateData: times };
  }
  if (known.status !== 'CANCELLED') return null;
  return { type: 'lesson_rescheduled', templateData: { ...times, isRestored: true } };
}

/** A queued mail about a changed lesson that a newer save replaces. */
export interface WithdrawnMail {
  notification_type: string;
  created_at: string | null;
  claimed_at: string | null;
  template_data: unknown;
}

/** As long as a claim of `claim_pending_notifications` holds (its default). */
const CLAIM_TTL_MS = 600_000;

/** What the reader of this mail knows; null when the mail holds no exact time. */
function toldBy({ notification_type, template_data }: WithdrawnMail): LessonState | null {
  const { lessonAt, newAt } = (template_data ?? {}) as { lessonAt?: string; newAt?: string };
  const isCancellation = notification_type === 'lesson_cancelled';
  const scheduledAt = isCancellation ? lessonAt : newAt;
  return scheduledAt ? { status: isCancellation ? 'CANCELLED' : 'SCHEDULED', scheduledAt } : null;
}

/**
 * What the student was last told. A mail that a drain has taken is on its way, so
 * they know what it says. One that still waits has told them nothing, so the
 * oldest of those remembers what they know.
 */
export function knownToStudent(
  withdrawn: WithdrawnMail[],
  before: LessonState,
  now: number = Date.now()
): LessonState {
  const mails = [...withdrawn].sort((a, b) =>
    (a.created_at ?? '').localeCompare(b.created_at ?? '')
  );
  const onItsWay = mails.findLast(
    ({ claimed_at }) => claimed_at !== null && Date.parse(claimed_at) > now - CLAIM_TTL_MS
  );
  const told = onItsWay && toldBy(onItsWay);
  if (told) return told;
  return (mails[0]?.template_data as { known?: LessonState } | null | undefined)?.known ?? before;
}
