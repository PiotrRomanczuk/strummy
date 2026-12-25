import 'server-only';

import { DEFAULT_LOCALE, isAppLocale } from '@/i18n/locales';
import { addDays, formatBillingDay, warsawToday } from '@/lib/services/billing/billing-dates';

import type { AdminClient, BillingNotice } from './billing-notice';

/** Days before the last day: the first notice leaves time to plan, the last one to book. */
const FIRST_NOTICE_DAYS = 14;
const LAST_NOTICE_DAYS = 3;

/** Paid packages whose last day is today or within two weeks. */
async function readExpiring(admin: AdminClient, today: string) {
  const { data, error } = await admin
    .from('package_purchases')
    .select(
      `id, teacher_id, student_id, description, paid_at, expires_on,
       student:profiles!package_purchases_student_id_fkey(locale)`
    )
    .eq('status', 'paid')
    .gte('expires_on', today)
    .lte('expires_on', addDays(today, FIRST_NOTICE_DAYS));
  if (error) throw new Error(`expiring packages could not be read: ${error.message}`);
  return data;
}

type Expiring = Awaited<ReturnType<typeof readExpiring>>[number];

/** Which of the two notices is due, or null: a package this short gets only the last one. */
function stageOf(sale: Expiring, lastDay: string, today: string): 'first' | 'last' | null {
  if (lastDay <= addDays(today, LAST_NOTICE_DAYS)) return 'last';
  const paidOn = sale.paid_at ? warsawToday(new Date(sale.paid_at)) : today;
  return lastDay <= addDays(paidOn, FIRST_NOTICE_DAYS) ? null : 'first';
}

/** Lessons of this package that will be lost: the same calculation that later takes them off. */
async function lessonsAtRisk(admin: AdminClient, sale: Expiring, lastDay: string) {
  const { data, error } = await admin.rpc('package_expiry_amounts', {
    p_teacher_id: sale.teacher_id,
    p_student_id: sale.student_id,
    p_today: addDays(lastDay, 1),
  });
  if (error) throw new Error(`lessons of a package could not be counted: ${error.message}`);
  return data.find((row) => row.sale_id === sale.id)?.lessons ?? 0;
}

/** Students with unused lessons in a package that expires in two weeks, and again in three days. */
export async function findPackageExpiringNotices(
  admin: AdminClient,
  now: Date
): Promise<BillingNotice[]> {
  const today = warsawToday(now);
  const notices: BillingNotice[] = [];
  for (const sale of await readExpiring(admin, today)) {
    const lastDay = sale.expires_on;
    const stage = lastDay && stageOf(sale, lastDay, today);
    if (!lastDay || !stage) continue;
    const lessonsLeft = await lessonsAtRisk(admin, sale, lastDay);
    if (lessonsLeft === 0) continue;
    const locale = isAppLocale(sale.student?.locale) ? sale.student.locale : DEFAULT_LOCALE;
    notices.push({
      type: 'package_expiring',
      recipientUserId: sale.student_id,
      purchaseId: sale.id,
      teacher_id: sale.teacher_id,
      student_id: sale.student_id,
      templateData: {
        itemName: sale.description,
        lastDay: formatBillingDay(lastDay, locale),
        lessonsLeft,
        studentId: sale.student_id,
        expiresOn: lastDay,
        stage,
      },
    });
  }
  return notices;
}
