/**
 * Who may issue a sale's inFakt document. Reading "no document yet" and then
 * calling inFakt is not atomic: the sale, "Ponów" in two tabs and
 * `saveBillingCustomer` can all run at once. So a run first claims the sale
 * with one conditional UPDATE (`pending`/`failed` → `issuing`); Postgres
 * re-checks the WHERE of a concurrent UPDATE after the first one commits, so
 * exactly one run wins and only the winner calls inFakt.
 *
 * A sale left `issuing` (a run died, or inFakt issued a document Strummy could
 * not store) is never claimed again by itself: a document may exist in inFakt
 * and issuing another would be a second accounting document.
 */
import { createLogger } from '@/lib/logger';

import { encodeInvoiceError, type InvoiceErrorCode } from './invoice-error';
import type { InvoiceDeps } from './invoicing';

const log = createLogger('invoice-claim');

type Admin = InvoiceDeps['admin'];

/** The statuses a document may still be issued from. */
export const OPEN_INVOICE_STATUSES = ['pending', 'failed'] as const;
/** The status a run holds the sale in while it talks to inFakt. */
const HELD = ['issuing'] as const;

/** Take the sale for this run. False: another run holds it, or it has a document. */
export async function claimPurchaseForIssuing(admin: Admin, purchaseId: string): Promise<boolean> {
  const { data, error } = await admin
    .from('package_purchases')
    .update({ invoice_status: 'issuing', invoice_error: null })
    .eq('id', purchaseId)
    .is('infakt_invoice_id', null)
    .in('status', ['pending', 'paid'])
    .in('invoice_status', [...OPEN_INVOICE_STATUSES])
    .select('id');
  if (error) {
    log.error('Failed to claim a sale for invoicing', { error, purchaseId });
    return false;
  }
  return (data ?? []).length === 1;
}

/**
 * Record why the sale has no invoice (`failed`, "Ponów" retries it). Only a
 * sale with no document, and only from `from`: by default the claim this run
 * holds, so a failure never overwrites another run's claim.
 */
export async function recordInvoiceFailure(
  admin: Admin,
  purchaseId: string,
  code: InvoiceErrorCode,
  message: string,
  from: readonly string[] = HELD
): Promise<void> {
  const { error } = await admin
    .from('package_purchases')
    .update({ invoice_status: 'failed', invoice_error: encodeInvoiceError(code, message) })
    .eq('id', purchaseId)
    .is('infakt_invoice_id', null)
    .in('invoice_status', [...from]);
  if (error) log.error('Failed to record an invoice failure', { error, purchaseId });
}

/**
 * inFakt issued a document that Strummy could not store. The sale stays
 * `issuing` (never claimed again) and says which document to look at; if even
 * this write fails it still stays `issuing`, so nothing re-issues it.
 */
export async function recordOrphanDocument(
  admin: Admin,
  purchaseId: string,
  document: { id: number; number: string | null }
): Promise<void> {
  const message = `inFakt id ${document.id}, number ${document.number ?? '?'}`;
  await holdWithError(admin, purchaseId, 'orphan_document', message);
}

/**
 * The create request got no clear answer: it timed out, the connection broke,
 * or inFakt answered 5xx or an unreadable body. inFakt may have issued the
 * document anyway (OpenProject #3741: a "Ponów" after a 15 s timeout made a
 * second invoice). The sale stays `issuing`, without "Ponów", until someone
 * checks inFakt.
 */
export async function recordUnknownDocument(
  admin: Admin,
  purchaseId: string,
  reason: string
): Promise<void> {
  await holdWithError(admin, purchaseId, 'unknown_document', reason);
}

async function holdWithError(
  admin: Admin,
  purchaseId: string,
  code: 'orphan_document' | 'unknown_document',
  message: string
): Promise<void> {
  const { error } = await admin
    .from('package_purchases')
    .update({ invoice_error: encodeInvoiceError(code, message) })
    .eq('id', purchaseId)
    .in('invoice_status', [...HELD]);
  if (error)
    log.error('Failed to hold a sale for a manual inFakt check', { error, purchaseId, code });
}
