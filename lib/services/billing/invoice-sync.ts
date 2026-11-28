import { ensurePaymentLink, issuePurchaseDocument, recordInvoiceFailure } from './invoice-issue';
import { loadPurchaseRecord, type PurchaseRecord } from './invoice-purchase';
import type { InvoiceDeps } from './invoicing';

export type SyncOutcome =
  /** Nothing to do: no inFakt here, an old sale, or a withdrawn one. */
  | 'idle'
  /** The invoice exists and every step that could be done is done. */
  | 'synced'
  /** A step failed; `invoice_status` says so and the next sync retries. */
  | 'failed'
  | 'not_found';

/** Sales that never go to inFakt: sold without a key, or before BIL-11. */
const isOutsideInvoicing = (purchase: PurchaseRecord) =>
  purchase.invoice_status === 'skipped' || purchase.status === 'cancelled';

/**
 * Do the next missing inFakt step for one sale. Idempotent: run it after the
 * sale, from "Ponów", from the webhook and from the daily dispatcher — a step
 * already done is skipped, so two runs never issue two invoices.
 *
 *   no document yet          → issue it (needs the payer's inFakt client)
 *   unpaid, no payment link  → ask for one (refusal is fine: no quick payments yet)
 */
export async function syncPurchaseInvoice(
  deps: InvoiceDeps,
  purchaseId: string
): Promise<SyncOutcome> {
  const purchase = await loadPurchaseRecord(deps.admin, purchaseId);
  if (!purchase) return 'not_found';
  if (isOutsideInvoicing(purchase) || deps.invoicing.status === 'skipped') return 'idle';

  if (deps.invoicing.status === 'invalid') {
    // An issued document keeps its status: the fault is here, not in inFakt.
    if (!purchase.infakt_invoice_id) {
      const issues = deps.invoicing.issues.join('; ');
      await recordInvoiceFailure(deps.admin, purchase.id, 'config', issues);
    }
    return 'failed';
  }
  const { client } = deps.invoicing;

  let current: PurchaseRecord | null = purchase;
  if (!current.infakt_invoice_id) {
    current = await issuePurchaseDocument(deps.admin, client, current);
    if (!current) return 'failed';
  }
  if (current.status === 'pending') {
    current = await ensurePaymentLink(deps.admin, client, current);
  }
  await clearRecoveredFailure(deps.admin, current);
  return 'synced';
}

/** A document that exists and needed nothing more is `issued`, whatever failed before. */
async function clearRecoveredFailure(admin: InvoiceDeps['admin'], purchase: PurchaseRecord) {
  if (purchase.invoice_status === 'issued' && !purchase.invoice_error) return;
  await admin
    .from('package_purchases')
    .update({ invoice_status: 'issued', invoice_error: null })
    .eq('id', purchase.id);
}

/** The `invoice_status` a new sale starts with, given what this deployment can do. */
export function initialInvoiceStatus(invoicing: InvoiceDeps['invoicing']): 'pending' | 'skipped' {
  return invoicing.status === 'skipped' ? 'skipped' : 'pending';
}
