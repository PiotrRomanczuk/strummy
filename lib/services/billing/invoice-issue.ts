import type { InfaktClient, InfaktError } from '@/lib/invoicing';
import { createLogger } from '@/lib/logger';

import { encodeInvoiceError, type InvoiceErrorCode } from './invoice-error';
import type { InvoiceDeps } from './invoicing';
import type { PurchaseRecord } from './invoice-purchase';

const log = createLogger('invoice-issue');

type Admin = InvoiceDeps['admin'];

/** Leave the purchase as it is and record why its invoice is missing. */
export async function recordInvoiceFailure(
  admin: Admin,
  purchaseId: string,
  code: InvoiceErrorCode,
  message: string
): Promise<void> {
  const { error } = await admin
    .from('package_purchases')
    .update({ invoice_status: 'failed', invoice_error: encodeInvoiceError(code, message) })
    .eq('id', purchaseId);
  if (error) log.error('Failed to record an invoice failure', { error, purchaseId });
}

const recordInfaktFailure = (admin: Admin, purchaseId: string, failure: InfaktError) =>
  recordInvoiceFailure(admin, purchaseId, failure.kind, failure.message);

/** The payer's client id in inFakt, or null before "Dane do faktury" was filled in. */
async function findBuyerClientId(admin: Admin, payerId: string): Promise<number | null> {
  const { data } = await admin
    .from('billing_customers')
    .select('infakt_client_id')
    .eq('profile_id', payerId)
    .maybeSingle();
  const id = Number(data?.infakt_client_id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Issue the purchase's document in inFakt and keep its id and number. Every
 * failure leaves the sale untouched and marks only the invoice as `failed`.
 * Returns the updated record, or null when nothing was issued.
 */
export async function issuePurchaseDocument(
  admin: Admin,
  client: InfaktClient,
  purchase: PurchaseRecord
): Promise<PurchaseRecord | null> {
  const clientId = await findBuyerClientId(admin, purchase.payer_id);
  if (clientId === null) {
    await recordInvoiceFailure(admin, purchase.id, 'missing_buyer', 'no inFakt client');
    return null;
  }

  const issued = await client.issueDocument({
    clientId,
    description: purchase.description,
    grossPriceCents: purchase.amount_cents,
    ...(purchase.due_on ? { paymentDueOn: purchase.due_on } : {}),
  });
  if (!issued.ok) {
    await recordInfaktFailure(admin, purchase.id, issued.error);
    return null;
  }
  // A synchronous create always returns the numeric id; without it the
  // webhook (which re-reads by id) could never find this purchase again.
  if (issued.value.id === null) {
    await recordInvoiceFailure(admin, purchase.id, 'invalid_response', 'document without an id');
    return null;
  }

  const fields = {
    infakt_invoice_id: String(issued.value.id),
    invoice_number: issued.value.number,
    invoice_status: 'issued',
    invoice_error: null,
  };
  const { error } = await admin.from('package_purchases').update(fields).eq('id', purchase.id);
  if (error) {
    // The document exists in inFakt but not here: say so loudly, it needs a hand.
    log.error('Issued an inFakt document but could not store it', {
      error,
      purchaseId: purchase.id,
      infaktId: issued.value.id,
    });
    return null;
  }
  return { ...purchase, ...fields };
}

/**
 * Ask inFakt for the quick-payment link. A refusal is not an invoice failure:
 * the account may not have quick payments yet (sandbox, or Autopay not
 * confirmed); the daily sync asks again, and the link appears once it can.
 */
export async function ensurePaymentLink(
  admin: Admin,
  client: InfaktClient,
  purchase: PurchaseRecord
): Promise<PurchaseRecord> {
  if (purchase.payment_url || !purchase.infakt_invoice_id) return purchase;

  const link = await client.createPaymentLink(purchase.infakt_invoice_id);
  if (!link.ok) {
    log.info('No quick-payment link for this invoice', {
      purchaseId: purchase.id,
      kind: link.error.kind,
    });
    return purchase;
  }
  const { error } = await admin
    .from('package_purchases')
    .update({ payment_url: link.value.url })
    .eq('id', purchase.id);
  if (error) log.error('Failed to store the payment link', { error, purchaseId: purchase.id });
  return error ? purchase : { ...purchase, payment_url: link.value.url };
}
