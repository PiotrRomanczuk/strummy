import { isPaid, type InfaktClient } from '@/lib/invoicing';
import { createLogger } from '@/lib/logger';

import { recordInfaktPayment, stepFor, type PaymentStep } from './invoice-payment';
import type { PurchaseRecord } from './invoice-purchase';
import type { InvoiceDeps } from './invoicing';

const log = createLogger('invoice-withdraw');

/**
 * The teacher withdrew the sale ("Anuluj") but its document is still in
 * inFakt. Money that arrived anyway is recorded like any other payment;
 * otherwise the payment link is turned off. `payment_url` stays until inFakt
 * confirms, and the daily sync retries while it is there. The document itself
 * is never deleted here: that is an accounting decision.
 */
export async function withdrawFromInfakt(
  admin: InvoiceDeps['admin'],
  client: InfaktClient,
  purchase: PurchaseRecord,
  now: Date
): Promise<PaymentStep> {
  if (!purchase.infakt_invoice_id) return 'done';
  const document = await client.getDocument(purchase.infakt_invoice_id);
  if (document.ok && isPaid(document.value)) {
    return recordInfaktPayment(admin, purchase, document.value.paidDate, now);
  }
  if (!document.ok && document.error.kind !== 'not_found') return stepFor(document.error);
  if (!purchase.payment_url) return 'done';

  if (document.ok) {
    const removed = await client.deletePaymentLink(purchase.infakt_invoice_id);
    if (!removed.ok && removed.error.kind !== 'not_found') {
      log.warn('Could not turn off the payment link of a withdrawn sale', {
        purchaseId: purchase.id,
        kind: removed.error.kind,
      });
      return stepFor(removed.error);
    }
  }
  const { error } = await admin
    .from('package_purchases')
    .update({ payment_url: null })
    .eq('id', purchase.id)
    .eq('status', 'cancelled');
  if (error) log.error('Failed to clear a payment link', { error, purchaseId: purchase.id });
  return error ? 'unavailable' : 'done';
}
