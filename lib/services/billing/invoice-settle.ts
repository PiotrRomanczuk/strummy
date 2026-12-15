import { createLogger } from '@/lib/logger';

import type { InvoiceDeps } from './invoicing';

const log = createLogger('invoice-settle');

/** Postgres unique_violation: the ledger already holds this purchase's credit. */
const UNIQUE_VIOLATION = '23505';

export type SettleInput = {
  purchaseId: string;
  /** `infakt` when inFakt reported the payment; otherwise how the teacher was paid. */
  method: 'infakt' | 'transfer' | 'cash' | 'other';
  paidAt: string;
  /** Who recorded it: the teacher, or null for the inFakt sync. */
  actorId: string | null;
  /** Pin the write to this teacher's own sales (the teacher's "Wpłata"). */
  teacherId?: string;
};

export type SettleResult = { purchaseId: string; studentId: string } | { error: string };

/**
 * Mark a sale paid and credit its lessons. Two writes, ordered so a retry
 * always converges: the purchase becomes `paid` first (only from `pending`),
 * then the credit is ensured — the ledger's unique index turns a second
 * credit for the same purchase into a no-op. Settling twice, from "Wpłata",
 * the webhook or the daily sync in any order, leaves exactly one `+N`.
 */
export async function settlePurchase(
  admin: InvoiceDeps['admin'],
  input: SettleInput
): Promise<SettleResult> {
  let update = admin
    .from('package_purchases')
    .update({ status: 'paid', paid_at: input.paidAt, payment_method: input.method })
    .eq('id', input.purchaseId)
    .eq('status', 'pending');
  if (input.teacherId) update = update.eq('teacher_id', input.teacherId);
  const { error: updateError } = await update;
  if (updateError) {
    log.error('Failed to mark package purchase paid', { error: updateError });
    return { error: updateError.message };
  }

  let read = admin
    .from('package_purchases')
    .select('id, teacher_id, student_id, lesson_count, status')
    .eq('id', input.purchaseId);
  if (input.teacherId) read = read.eq('teacher_id', input.teacherId);
  const { data: purchase } = await read.maybeSingle();
  if (!purchase) return { error: 'Purchase not found' };
  if (purchase.status !== 'paid') return { error: 'Purchase is not awaiting payment' };

  const { error: creditError } = await admin.from('lesson_credit_entries').insert({
    teacher_id: purchase.teacher_id,
    student_id: purchase.student_id,
    delta: purchase.lesson_count,
    reason: 'purchase',
    purchase_id: purchase.id,
    created_by: input.actorId,
  });
  if (creditError && creditError.code !== UNIQUE_VIOLATION) {
    log.error('Failed to credit package purchase', { error: creditError });
    return { error: creditError.message };
  }
  return { purchaseId: purchase.id, studentId: purchase.student_id };
}
