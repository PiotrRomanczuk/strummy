import type { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';

import { warsawToday } from './billing-dates';

const log = createLogger('billing-start');

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Make sure the teacher's held lessons count from today at the latest. Without
 * a start date no lesson ever leaves the balance, so a student who bought a
 * package would keep "4 lessons left" for good (OpenProject #2710). A date the
 * teacher set is never moved: only an empty one is filled in.
 *
 * Today's lessons already confirmed before the sale have no ledger entry yet;
 * the rebuild adds it, as it does when the date is saved in the settings.
 *
 * Call it after the sale is stored: a refused sale must not start anything. A
 * failure here is logged and does not undo the sale; the next sale tries again.
 */
export async function startBillingIfUnset(
  admin: AdminClient,
  teacherId: string,
  now: Date
): Promise<void> {
  const created = await admin
    .from('billing_settings')
    .upsert({ teacher_id: teacherId }, { onConflict: 'teacher_id', ignoreDuplicates: true });
  if (created.error) return logFailure(created.error);

  const started = await admin
    .from('billing_settings')
    .update({ billing_start_on: warsawToday(now) })
    .eq('teacher_id', teacherId)
    .is('billing_start_on', null)
    .select('teacher_id');
  if (started.error) return logFailure(started.error);
  if (started.data.length === 0) return;

  const rebuilt = await admin.rpc('rebuild_lesson_credit_entries', { p_teacher_id: teacherId });
  if (rebuilt.error) logFailure(rebuilt.error);
}

function logFailure(error: { message: string }): void {
  log.error('Failed to start counting lessons', { error });
}
