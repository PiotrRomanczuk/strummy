import type { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';

const log = createLogger('first-lesson-held');

type AdminClient = ReturnType<typeof createAdminClient>;
type FirstLessonSale = { purchaseId: string; teacherId: string; studentId: string };

/** `lesson_credit_entries_lesson_once_idx`: the lesson is on the balance already. */
const UNIQUE_VIOLATION = '23505';

/**
 * The first lesson is often sold after it was held. Paying adds +1, and a
 * lesson from before the billing start takes no −1 by itself, so the student
 * would keep one lesson for free. This takes that −1 for the student's earliest
 * held lesson and names the sale on it, so it survives a rebuild of the ledger
 * and leaves with the sale. A lesson that counts anyway is not charged twice,
 * and one still to be held is charged when it is.
 *
 * Call it after `startBillingIfUnset`. A failure is logged and leaves the sale:
 * the teacher can correct the balance.
 */
export async function chargeHeldFirstLesson(
  admin: AdminClient,
  { purchaseId, teacherId, studentId }: FirstLessonSale
): Promise<void> {
  const held = await admin
    .from('lessons')
    .select('id')
    .eq('teacher_id', teacherId)
    .eq('student_id', studentId)
    .eq('status', 'COMPLETED')
    .is('deleted_at', null)
    .order('scheduled_at')
    .limit(1)
    .maybeSingle();
  if (held.error) return logFailure(held.error);
  if (!held.data) return;

  const { error } = await admin.from('lesson_credit_entries').insert({
    teacher_id: teacherId,
    student_id: studentId,
    delta: -1,
    reason: 'lesson',
    lesson_id: held.data.id,
    purchase_id: purchaseId,
  });
  if (error && error.code !== UNIQUE_VIOLATION) logFailure(error);
}

/**
 * The first lesson was withdrawn: the −1 taken with it goes too. The rebuild
 * puts it back when the lesson counts on its own by now, because the teacher
 * moved the billing start to an earlier day.
 */
export async function releaseHeldFirstLesson(
  admin: AdminClient,
  { purchaseId, teacherId }: Omit<FirstLessonSale, 'studentId'>
): Promise<void> {
  const released = await admin
    .from('lesson_credit_entries')
    .delete()
    .eq('purchase_id', purchaseId)
    .eq('reason', 'lesson')
    .select('id');
  if (released.error) return logFailure(released.error);
  if (released.data.length === 0) return;

  const rebuilt = await admin.rpc('rebuild_lesson_credit_entries', { p_teacher_id: teacherId });
  if (rebuilt.error) logFailure(rebuilt.error);
}

function logFailure(error: { message: string }): void {
  log.error('Failed to settle the first lesson held before its sale', { error });
}
