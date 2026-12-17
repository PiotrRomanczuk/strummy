import type { InfaktClient, InfaktError } from '@/lib/invoicing';
import { createLogger } from '@/lib/logger';

import { recordInvoiceFailure, recordOrphanDocument, recordUnknownDocument } from './invoice-claim';
import type { InvoiceDeps } from './invoicing';
import type { PurchaseRecord } from './invoice-purchase';

const log = createLogger('invoice-issue');

type Admin = InvoiceDeps['admin'];

const recordInfaktFailure = (admin: Admin, purchaseId: string, failure: InfaktError) =>
  recordInvoiceFailure(admin, purchaseId, failure.kind, failure.message);

/**
 * Did inFakt perhaps create the document although the request failed? Yes when
 * no answer arrived (timeout, broken connection), the answer was a 5xx, or a
 * success body could not be read. A 4xx is a refusal: nothing was created.
 */
export function mayHaveCreatedDocument(failure: InfaktError): boolean {
  if (failure.kind === 'network' || failure.kind === 'invalid_response') return true;
  return failure.status !== null && failure.status >= 500;
}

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
 * Issue the purchase's document in inFakt and keep its id and number. Call it
 * only while holding the claim (`claimPurchaseForIssuing`). A refusal leaves
 * the sale untouched and marks only the invoice as `failed`, which releases the
 * claim; an unclear answer keeps the claim (`recordUnknownDocument`). Returns the updated record, or null when nothing was stored.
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
    if (mayHaveCreatedDocument(issued.error)) {
      log.warn('inFakt gave no clear answer to a create; holding the sale', {
        purchaseId: purchase.id,
        kind: issued.error.kind,
        status: issued.error.status,
      });
      await recordUnknownDocument(
        admin,
        purchase.id,
        issued.error.status === null ? issued.error.kind : `HTTP ${issued.error.status}`
      );
      return null;
    }
    await recordInfaktFailure(admin, purchase.id, issued.error);
    return null;
  }
  // A synchronous create always returns the numeric id; without it the
  // webhook (which re-reads by id) could never find this purchase again. A
  // success means the document most likely exists, so hold the sale like any
  // unclear answer: a retry would issue a second invoice (#1561 review).
  if (issued.value.id === null) {
    await recordUnknownDocument(admin, purchase.id, 'invalid_response: document without an id');
    return null;
  }

  const fields = {
    infakt_invoice_id: String(issued.value.id),
    invoice_number: issued.value.number,
    // `pending` until the sync has done every step after it: if this run dies now,
    // the daily sync finds the sale. With a document id it is never issued again.
    invoice_status: 'pending',
    invoice_error: null,
  };
  const { error } = await admin.from('package_purchases').update(fields).eq('id', purchase.id);
  if (error) {
    // The document exists in inFakt but not here: keep the claim so no run
    // issues a second one, and say which document needs a hand.
    log.error('Issued an inFakt document but could not store it', {
      error,
      purchaseId: purchase.id,
      infaktId: issued.value.id,
    });
    await recordOrphanDocument(admin, purchase.id, {
      id: issued.value.id,
      number: issued.value.number,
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
