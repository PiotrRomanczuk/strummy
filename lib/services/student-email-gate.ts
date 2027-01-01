/** A lesson cancelled or moved. The lessons triggers write the in-app notice: the pipeline only mails these. */
export const LESSON_CHANGE_TYPES: ReadonlySet<string> = new Set([
  'lesson_cancelled',
  'lesson_rescheduled',
]);

/** Mail to whoever pays for the lessons: family mail also when the payer is a parent, who is no student. */
const PAYER_TYPES: ReadonlySet<string> = new Set(['payment_requested', 'payment_reminder']);

/** Does the student e-mail switch decide about this mail? A parent's copy is student mail too,
 *  and a mail about a changed lesson always goes to the student side. */
export function isStudentSideMail(
  type: string,
  recipient: { isStudent: boolean | null; isGuardianCopy?: boolean }
): boolean {
  return (
    Boolean(recipient.isStudent || recipient.isGuardianCopy) ||
    PAYER_TYPES.has(type) ||
    LESSON_CHANGE_TYPES.has(type)
  );
}

/**
 * Student e-mail kill switch (one definition for the notification service and
 * the queue processor).
 *
 * STUDENT_EMAILS_ENABLED=true lets every student e-mail through.
 * STUDENT_EMAIL_TYPES=lesson_recap,... lets only the listed notification types
 * through — added 2026-10-21 so the post-lesson summary can be e-mailed without
 * switching on every other student e-mail (reminders, digests) at once.
 * Anything else: student e-mails are downgraded to in-app and logged as skipped.
 *
 * lesson_recap is special: the lessons trigger also queues a generic recap 30
 * minutes after every completed lesson. Through STUDENT_EMAIL_TYPES only the
 * recap that carries the teacher's summary is e-mailed — otherwise each lesson
 * would send two e-mails.
 */
export function isStudentEmailEnabled(
  type: string,
  templateData?: Record<string, unknown>
): boolean {
  if (process.env.STUDENT_EMAILS_ENABLED === 'true') return true;
  const allowed = (process.env.STUDENT_EMAIL_TYPES ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  if (!allowed.includes(type)) return false;
  return type !== 'lesson_recap' || Boolean(templateData?.summary);
}
