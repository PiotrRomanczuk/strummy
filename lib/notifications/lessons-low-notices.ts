import 'server-only';

import { studentState } from '@/lib/services/billing/teacher-finance-views.helpers';

import { LOOK_BACK_DAYS, type AdminClient, type BillingNotice } from './billing-notice';

type Pair = { teacher_id: string; student_id: string };

/** Who had a counted lesson in the last days. By the lesson's day: moving the billing start rewrites old entries. */
async function readRecentPairs(admin: AdminClient, now: Date): Promise<Pair[]> {
  const since = new Date(now.getTime() - LOOK_BACK_DAYS * 86_400_000).toISOString();
  const { data, error } = await admin
    .from('lesson_credit_entries')
    .select('teacher_id, student_id, lesson:lessons!inner(scheduled_at)')
    .eq('reason', 'lesson')
    .gte('lesson.scheduled_at', since);
  if (error) throw new Error(`recent lessons could not be read: ${error.message}`);
  const pairs = data.map(({ teacher_id, student_id }): [string, Pair] => [
    `${teacher_id}:${student_id}`,
    { teacher_id, student_id },
  ]);
  return [...new Map(pairs).values()];
}

/**
 * The notice for one pair, or null. Nobody hears it who has never bought a
 * package here, whose last one was the first lesson or is still untouched, or
 * who has already been asked to pay for the next.
 */
async function noticeFor(admin: AdminClient, pair: Pair): Promise<BillingNotice | null> {
  const [sales, entries] = await Promise.all([
    admin
      .from('package_purchases')
      .select('id, kind, status, lesson_count')
      .match(pair)
      .in('status', ['pending', 'paid'])
      .order('created_at', { ascending: false }),
    admin.from('lesson_credit_entries').select('delta').match(pair),
  ]);
  const error = sales.error ?? entries.error;
  if (error) throw new Error(`a lesson balance could not be read: ${error.message}`);

  const [latest] = sales.data ?? [];
  const isWaiting = sales.data?.some((sale) => sale.status === 'pending');
  if (!latest || isWaiting || latest.kind !== 'package') return null;
  const balance = (entries.data ?? []).reduce((sum, { delta }) => sum + delta, 0);
  if (studentState(balance) === 'ok' || balance === latest.lesson_count) return null;

  return {
    type: 'credits_low',
    recipientUserId: pair.student_id,
    purchaseId: latest.id,
    ...pair,
    // A debt reads as none left: "lessons left: -1" says nothing, the billing page has the number.
    templateData: { lessonsLeft: Math.max(balance, 0), studentId: pair.student_id },
  };
}

/** Students whose paid package with a teacher has one lesson left or none. */
export async function findLessonsLowNotices(
  admin: AdminClient,
  now: Date
): Promise<BillingNotice[]> {
  const notices: BillingNotice[] = [];
  for (const pair of await readRecentPairs(admin, now)) {
    const notice = await noticeFor(admin, pair);
    if (notice) notices.push(notice);
  }
  return notices;
}
