import { createLogger } from '@/lib/logger';
import { fetchAllRows } from '@/lib/services/fetch-all-rows';
import { createClient } from '@/lib/supabase/server';

import {
  computeTeacherFinance,
  type FinanceBalance,
  type FinanceSale,
  type TeacherFinance,
} from './teacher-finance.helpers';

const log = createLogger('teacher-finance-queries');

const SALE_LIMIT = 2000;

type Who = { profileId: string; isAdmin: boolean };

/**
 * What the teacher's Finanse page shows, read as the signed-in teacher or
 * admin. RLS decides which rows exist for them; the `teacher_id` filter is the
 * page's scope: a teacher sees their own sales, an admin all of them.
 */
export async function getTeacherFinance({ profileId, isAdmin }: Who): Promise<TeacherFinance> {
  const supabase = await createClient();
  const sales = supabase
    .from('package_purchases')
    .select(
      'id, student_id, description, amount_cents, refunded_cents, status, due_on, paid_at, created_at, payment_method'
    )
    .order('created_at', { ascending: false })
    .limit(SALE_LIMIT);
  // A balance is the sum of every entry, so the whole ledger is read, page by page.
  const credits = fetchAllRows((from, to) => {
    const entries = supabase.from('lesson_credit_entries').select('student_id, delta');
    const own = isAdmin ? entries : entries.eq('teacher_id', profileId);
    return own.order('id').range(from, to);
  }, 'lesson ledger');
  const [saleRows, creditRows] = await Promise.all([
    isAdmin ? sales : sales.eq('teacher_id', profileId),
    credits.then(
      (data) => ({ data, error: null }),
      (error: Error) => ({ data: [], error })
    ),
  ]);

  const studentIds = [
    ...new Set([
      ...(saleRows.data ?? []).map((row) => row.student_id),
      ...(creditRows.data ?? []).map((row) => row.student_id),
    ]),
  ];
  const names = studentIds.length
    ? await supabase.from('profiles').select('id, full_name, email').in('id', studentIds)
    : { data: [], error: null };

  const failed = [saleRows, creditRows, names].find((result) => result.error);
  if (failed?.error) log.error('Failed to load teacher finance', { error: failed.error });

  const nameOf = new Map(
    (names.data ?? []).map((row) => [row.id, row.full_name || row.email || ''] as const)
  );
  const sold: FinanceSale[] = (saleRows.data ?? []).map((row) => ({
    id: row.id,
    studentId: row.student_id,
    studentName: nameOf.get(row.student_id) ?? '',
    description: row.description,
    amountCents: row.amount_cents - (row.refunded_cents ?? 0),
    status: row.status as FinanceSale['status'],
    dueOn: row.due_on,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    paymentMethod: row.payment_method,
  }));

  const totals = new Map<string, number>();
  for (const row of creditRows.data ?? []) {
    totals.set(row.student_id, (totals.get(row.student_id) ?? 0) + row.delta);
  }
  const balances: FinanceBalance[] = [...totals].map(([studentId, balance]) => ({
    studentId,
    studentName: nameOf.get(studentId) ?? '',
    balance,
  }));

  return {
    hasLoadError: Boolean(failed?.error),
    ...computeTeacherFinance(sold, balances, new Date()),
  };
}
