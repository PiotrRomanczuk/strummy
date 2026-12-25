import { isPaid, type InfaktClient, type InfaktError } from '@/lib/invoicing';
import { createLogger } from '@/lib/logger';

import { warsawToday } from './billing-dates';
import { encodeInvoiceError } from './invoice-error';
import type { PurchaseRecord } from './invoice-purchase';
import { settlePurchase } from './invoice-settle';
import type { InvoiceDeps } from './invoicing';

const log = createLogger('invoice-payment');

type Admin = InvoiceDeps['admin'];

/** `done`: nothing left · `failed`: refused for good · `unavailable`: no answer, try again later. */
export type PaymentStep = 'done' | 'failed' | 'unavailable';

export const stepFor = (error: InfaktError): PaymentStep =>
  error.isRetryable ? 'unavailable' : 'failed';

/** A payment step on an existing document failed: `failed` keeps the document id for "Ponów". */
export async function recordDocumentFailure(admin: Admin, purchaseId: string, error: InfaktError) {
  const { error: dbError } = await admin
    .from('package_purchases')
    .update({
      invoice_status: 'failed',
      invoice_error: encodeInvoiceError(error.kind, error.message),
    })
    .eq('id', purchaseId)
    .not('infakt_invoice_id', 'is', null);
  if (dbError) log.error('Failed to record an invoice failure', { error: dbError, purchaseId });
}

/** inFakt keeps a date; the ledger wants an instant. Today's payment is now, an older one noon UTC. */
function paidAtFrom(paidDate: string | null, now: Date): string {
  if (!paidDate || paidDate === warsawToday(now)) return now.toISOString();
  return `${paidDate}T12:00:00.000Z`;
}

/** Record here a payment inFakt reports, on the day inFakt gives. */
export async function recordInfaktPayment(
  admin: Admin,
  purchase: PurchaseRecord,
  paidDate: string | null,
  now: Date
): Promise<PaymentStep> {
  const settled = await settlePurchase(admin, {
    purchaseId: purchase.id,
    method: 'infakt',
    paidAt: paidAtFrom(paidDate, now),
    actorId: null,
  });
  if ('error' in settled) {
    log.error('inFakt reports a payment Strummy could not record', {
      purchaseId: purchase.id,
      reason: settled.error,
    });
    // The money is in inFakt and not here: the webhook must be delivered again.
    return 'unavailable';
  }
  log.info('Payment from inFakt recorded', { purchaseId: purchase.id });
  return 'done';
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
    if (!document.error.isRetryable) {
      await recordDocumentFailure(admin, purchase.id, document.error);
    }
    return stepFor(document.error);
  }
  if (!isPaid(document.value)) return 'done';

  return recordInfaktPayment(admin, purchase, document.value.paidDate, now);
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
