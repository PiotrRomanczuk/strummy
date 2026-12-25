import { createLogger } from '@/lib/logger';

import { OPEN_INVOICE_STATUSES } from './invoice-claim';
import type { PurchaseRecord } from './invoice-purchase';
import type { InvoiceDeps } from './invoicing';
import { PAYER_COLUMNS, payerIdOf } from './payer';

const log = createLogger('invoice-payer');

/**
 * A sale made before the parent was linked (or unlinked) still names the old
 * payer. Just before its document is issued it moves to the student's payer of
 * today, whatever started the run: the details form, "Ponów" or the daily sync.
 *
 * Returns the sale to issue. `unavailable`: the database did not answer, so no
 * invoice goes out to a guessed buyer. `busy`: another run took the sale.
 */
export async function withCurrentPayer(
  admin: InvoiceDeps['admin'],
  purchase: PurchaseRecord
): Promise<PurchaseRecord | 'unavailable' | 'busy'> {
  const { data: student, error } = await admin
    .from('profiles')
    .select(PAYER_COLUMNS)
    .eq('id', purchase.student_id)
    .maybeSingle();
  if (error || !student) {
    log.error('Failed to read who pays for a sale', { error, purchaseId: purchase.id });
    return 'unavailable';
  }
  const payerId = payerIdOf(student);
  if (payerId === purchase.payer_id) return purchase;

  const { data: moved, error: moveError } = await admin
    .from('package_purchases')
    .update({ payer_id: payerId })
    .eq('id', purchase.id)
    .is('infakt_invoice_id', null)
    .in('invoice_status', [...OPEN_INVOICE_STATUSES])
    .select('id');
  if (moveError) {
    log.error('Failed to move a sale to its payer', { error: moveError, purchaseId: purchase.id });
    return 'unavailable';
  }
  return moved.length === 1 ? { ...purchase, payer_id: payerId } : 'busy';
}
