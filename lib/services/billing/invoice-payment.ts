import { isPaid, type InfaktClient, type InfaktError } from '@/lib/invoicing';
import { createLogger } from '@/lib/logger';

import { warsawToday } from './billing-dates';
import { encodeInvoiceError } from './invoice-error';
import type { PurchaseRecord } from './invoice-purchase';
import { settlePurchase } from './invoice-settle';
import type { InvoiceDeps } from './invoicing';

const log = createLogger('invoice-payment');

type Admin = InvoiceDeps['admin'];

/** `done`: nothing left · `failed`: recorded on the sale · `unavailable`: inFakt did not answer. */
export type PaymentStep = 'done' | 'failed' | 'unavailable';

const stepFor = (error: InfaktError): PaymentStep => (error.isRetryable ? 'unavailable' : 'failed');

/**
 * A step after the document exists failed: `failed` with the document id
 * kept, so "Ponów" and the daily sync retry that step. Never touches a sale
 * without a document — those belong to the issuing claim (invoice-claim.ts).
 */
async function recordDocumentFailure(admin: Admin, purchaseId: string, error: InfaktError) {
  const { error: writeError } = await admin
    .from('package_purchases')
    .update({
      invoice_status: 'failed',
      invoice_error: encodeInvoiceError(error.kind, error.message),
    })
    .eq('id', purchaseId)
    .not('infakt_invoice_id', 'is', null);
  if (writeError)
    log.error('Failed to record an invoice failure', { error: writeError, purchaseId });
}

/** inFakt keeps a date; the ledger wants an instant. Today's payment is now, an older one noon UTC. */
function paidAtFrom(paidDate: string | null, now: Date): string {
  if (!paidDate || paidDate === warsawToday(now)) return now.toISOString();
  return `${paidDate}T12:00:00.000Z`;
}

/**
 * The payer paid in inFakt (the quick-payment link marks the document paid
 * by itself): the sale becomes paid with method `infakt` and its lessons are
 * credited. Paid is read from `status` only (see `isPaid`).
 */
export async function settleIfPaidInInfakt(
  admin: Admin,
  client: InfaktClient,
  purchase: PurchaseRecord,
  now: Date
): Promise<PaymentStep> {
  if (!purchase.infakt_invoice_id) return 'done';
  const document = await client.getDocument(purchase.infakt_invoice_id);
  if (!document.ok) {
    if (!document.error.isRetryable)
      await recordDocumentFailure(admin, purchase.id, document.error);
    return stepFor(document.error);
  }
  if (!isPaid(document.value)) return 'done';

  const settled = await settlePurchase(admin, {
    purchaseId: purchase.id,
    method: 'infakt',
    paidAt: paidAtFrom(document.value.paidDate, now),
    actorId: null,
  });
  if ('error' in settled) {
    log.error('inFakt reports a payment Strummy could not record', {
      purchaseId: purchase.id,
      reason: settled.error,
    });
    return 'failed';
  }
  log.info('Payment from inFakt recorded', { purchaseId: purchase.id });
  return 'done';
}

/**
 * The teacher recorded the payment here ("Wpłata"): mark the document paid
 * in inFakt as well, with the same day. A refusal is recorded on the sale
 * (invoice `failed`, document id kept), so "Ponów" and the daily sync retry.
 */
export async function ensurePaidInInfakt(
  admin: Admin,
  client: InfaktClient,
  purchase: PurchaseRecord,
  now: Date
): Promise<PaymentStep> {
  if (!purchase.infakt_invoice_id || purchase.payment_method === 'infakt') return 'done';

  const document = await client.getDocument(purchase.infakt_invoice_id);
  const fail = async (error: InfaktError) => {
    await recordDocumentFailure(admin, purchase.id, error);
    return stepFor(error);
  };
  if (!document.ok) return fail(document.error);
  if (isPaid(document.value)) return 'done';

  const paidDate = warsawToday(purchase.paid_at ? new Date(purchase.paid_at) : now);
  const marked = await client.markPaid(purchase.infakt_invoice_id, paidDate);
  return marked.ok ? 'done' : fail(marked.error);
}
