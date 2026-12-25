import 'server-only';

import { createLogger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';

import { addDays, warsawToday } from './billing-dates';
import { isExpired, type StudentPurchase } from './student-billing.helpers';

const log = createLogger('next-expiry');

/**
 * The first day on which this student will lose lessons if no more are held, or
 * null. A package whose lessons are all used does not count, whatever its date.
 *
 * `purchases` are the rows the caller could read under RLS. The calculation is
 * the one that later takes the lessons off (`package_expiry_amounts`); only the
 * service role may run it, so it is asked only about an account already read.
 */
export async function getNextExpiry(
  studentId: string,
  teacherId: string,
  purchases: Pick<StudentPurchase, 'id' | 'status' | 'expiresOn'>[]
): Promise<string | null> {
  const today = warsawToday(new Date());
  const limited = purchases.flatMap(({ id, status, expiresOn }) =>
    status === 'paid' && expiresOn && !isExpired({ status, expiresOn }, today)
      ? [{ id, expiresOn }]
      : []
  );
  const lastDay = limited
    .map((sale) => sale.expiresOn)
    .sort()
    .at(-1);
  if (!lastDay) return null;

  const { data, error } = await createAdminClient().rpc('package_expiry_amounts', {
    p_teacher_id: teacherId,
    p_student_id: studentId,
    p_today: addDays(lastDay, 1),
  });
  if (error) {
    log.error('Failed to work out which package expires next', { error });
    return null;
  }
  const withLessons = new Set(data.map((row) => row.sale_id));
  return (
    limited
      .filter((sale) => withLessons.has(sale.id))
      .map((sale) => sale.expiresOn)
      .sort()[0] ?? null
  );
}
