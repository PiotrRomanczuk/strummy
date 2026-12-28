import { createLogger } from '@/lib/logger';

import { inviteAfterFirstLesson } from './first-lesson-invite';
import type { InvoiceDeps } from './invoicing';

const log = createLogger('invoice-settle');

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
 * Mark a sale paid and credit its lessons, both or neither: one database
 * function, one transaction (`settle_package_purchase`). Settling twice, from
 * "Wpłata", the webhook or the daily sync in any order, leaves exactly one
 * `+N`. A withdrawn sale can be settled only by inFakt: the money arrived, so
 * the sale is paid again and its lessons count.
 *
 * A paid first lesson also invites the student (`inviteAfterFirstLesson`).
 */
export async function settlePurchase(
  admin: InvoiceDeps['admin'],
  input: SettleInput
): Promise<SettleResult> {
  const { data, error } = await admin
    .rpc('settle_package_purchase', {
      p_purchase_id: input.purchaseId,
      p_method: input.method,
      p_paid_at: input.paidAt,
      ...(input.actorId ? { p_actor_id: input.actorId } : {}),
      ...(input.teacherId ? { p_teacher_id: input.teacherId } : {}),
    })
    .single();
  if (error) {
    log.error('Failed to settle a package purchase', { error, purchaseId: input.purchaseId });
    return { error: error.message };
  }
  if (data.outcome === 'not_found') return { error: 'Purchase not found' };
  if (data.outcome === 'not_awaiting') return { error: 'Purchase is not awaiting payment' };
  if (data.outcome === 'reinstated') {
    log.warn('A withdrawn sale was paid in inFakt; it is paid again', {
      purchaseId: input.purchaseId,
    });
  }
  await inviteAfterFirstLesson(admin, input.purchaseId);
  return { purchaseId: input.purchaseId, studentId: data.settled_student_id };
}
