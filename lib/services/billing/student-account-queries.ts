import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';

import {
  toLedgerEntry,
  toPurchase,
  type LedgerEntry,
  type StudentPurchase,
} from './student-billing.helpers';

const log = createLogger('student-account-queries');

const LEDGER_LIMIT = 50;

const PURCHASE_COLUMNS =
  'id, kind, description, lesson_count, amount_cents, status, payment_method, payment_url, invoice_status, invoice_number, invoice_error, due_on, paid_at, refunded_cents, valid_days, expires_on, created_at';

const LEDGER_COLUMNS =
  'id, delta, reason, created_at, note, lesson:lessons(scheduled_at, status), purchase:package_purchases(description)';

export type StudentAccount = {
  /** A query failed: balance and history are not to be trusted. */
  hasLoadError: boolean;
  /** Lessons left; negative = lessons held and not paid for yet. Summed from every ledger row. */
  balance: number;
  /** The latest ledger rows, newest first. */
  ledger: LedgerEntry[];
  purchases: StudentPurchase[];
  lessonRate: number | null;
  /** False while this teacher never sold to or charged this student. */
  hasActivity: boolean;
};

/**
 * One student's balance, ledger and packages with one teacher, read as whoever
 * is signed in — the teacher, the student, or a parent. The balance belongs to
 * the pair: a package bought from one teacher never pays for another's lessons
 * (owner's decision, OpenProject #1489).
 */
export async function getStudentAccount(
  studentId: string,
  teacherId: string
): Promise<StudentAccount> {
  const supabase = await createClient();
  const [deltas, ledger, purchases, student] = await Promise.all([
    supabase
      .from('lesson_credit_entries')
      .select('delta')
      .eq('student_id', studentId)
      .eq('teacher_id', teacherId),
    supabase
      .from('lesson_credit_entries')
      .select(LEDGER_COLUMNS)
      .eq('student_id', studentId)
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false })
      .limit(LEDGER_LIMIT),
    supabase
      .from('package_purchases')
      .select(PURCHASE_COLUMNS)
      .eq('student_id', studentId)
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false }),
    supabase.from('profiles').select('lesson_rate').eq('id', studentId).maybeSingle(),
  ]);

  const failed = [deltas, ledger, purchases, student].find((result) => result.error);
  if (failed?.error) log.error('Failed to load student account', { error: failed.error });

  const rows = deltas.data ?? [];
  const purchaseRows = (purchases.data ?? []).map(toPurchase);
  return {
    hasLoadError: Boolean(failed?.error),
    balance: rows.reduce((sum, row) => sum + row.delta, 0),
    ledger: (ledger.data ?? []).map(toLedgerEntry),
    purchases: purchaseRows,
    lessonRate: student.data?.lesson_rate ?? null,
    hasActivity: rows.length > 0 || purchaseRows.length > 0,
  };
}
