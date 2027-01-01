import 'server-only';

import { createLogger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';

import { warsawToday } from './billing-dates';
import type { StudentPurchase } from './student-billing.helpers';

const log = createLogger('package-lessons-left');

/**
 * The teacher's sales with the lessons left of each paid package: what a refund
 * would give back. The same calculation as `refund_package_purchase`, which
 * decides.
 *
 * `purchases` are the rows the teacher could read under RLS. Only the service
 * role may run the calculation, so it is asked only about an account already
 * read. When it fails, no refund is offered.
 */
export async function withLessonsLeft(
  studentId: string,
  teacherId: string,
  purchases: StudentPurchase[]
): Promise<StudentPurchase[]> {
  if (!purchases.some((sale) => sale.status === 'paid')) return purchases;
  const { data, error } = await createAdminClient().rpc('package_lessons_left', {
    p_teacher_id: teacherId,
    p_student_id: studentId,
    p_today: warsawToday(new Date()),
  });
  if (error) log.error('Failed to count the lessons left of each package', { error });
  const left = new Map((data ?? []).map((row) => [row.sale_id, row.remaining]));
  return purchases.map((sale) => ({ ...sale, lessonsLeft: left.get(sale.id) ?? 0 }));
}
