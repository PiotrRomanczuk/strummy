import { createLogger } from '@/lib/logger';

import {
  claimPurchaseForIssuing,
  OPEN_INVOICE_STATUSES,
  recordInvoiceFailure,
} from './invoice-claim';
import { ensurePaymentLink, issuePurchaseDocument } from './invoice-issue';
import { ensurePaidInInfakt, settleIfPaidInInfakt, type PaymentStep } from './invoice-payment';
import { loadPurchaseRecord, type PurchaseRecord } from './invoice-purchase';
import { withdrawFromInfakt } from './invoice-withdraw';
import type { InvoiceDeps } from './invoicing';

const log = createLogger('invoice-sync');

export type SyncOutcome =
  /** Nothing to do: no inFakt here, an old sale, or one withdrawn before it had a document. */
  | 'idle'
  /** The invoice exists and every step that could be done is done. */
  | 'synced'
  /** A step failed; `invoice_status` says so and the next sync retries. */
  | 'failed'
  /** inFakt (network, 429, 5xx) or the database did not answer; try again later. */
  | 'unavailable'
  /** No document and another run holds the sale (or it awaits a manual check): nothing done. */
  | 'busy'
  | 'not_found';

/** Sales that never go to inFakt: sold without a key, before BIL-11, or withdrawn or refunded without a document. */
const isOutsideInvoicing = (purchase: PurchaseRecord) =>
  purchase.invoice_status === 'skipped' ||
  (['cancelled', 'refunded'].includes(purchase.status) && !purchase.infakt_invoice_id);

/**
 * Do the next missing inFakt step for one sale. Idempotent and safe to run
 * concurrently: after the sale, from "Ponów", from the webhook and from the
 * daily dispatcher. A step already done is skipped, and a document is issued
 * only by the run that claimed the sale (invoice-claim.ts), so two runs never
 * issue two invoices.
 *
 *   no document yet          → claim the sale, then issue it (needs the payer's inFakt client)
 *   unpaid, paid in inFakt   → mark the sale paid and credit the lessons, once
 *   unpaid, no payment link  → ask for one (refusal is fine: no quick payments yet)
 *   paid here ("Wpłata")     → mark the document paid in inFakt too
 *   withdrawn ("Anuluj")     → turn the payment link off, or record money that arrived anyway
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
      await recordInvoiceFailure(deps.admin, purchase.id, 'config', issues, OPEN_INVOICE_STATUSES);
    }
    return 'failed';
  }
  const { client } = deps.invoicing;

  const now = (deps.now ?? (() => new Date()))();

  let current = purchase;
  const isNewDocument = !purchase.infakt_invoice_id;
  if (isNewDocument) {
    if (!(await claimPurchaseForIssuing(deps.admin, purchase.id))) return 'busy';
    const issued = await issuePurchaseDocument(deps.admin, client, purchase);
    if (!issued) return 'failed';
    // "Wpłata" or "Anuluj" may have landed while inFakt was answering.
    current = (await loadPurchaseRecord(deps.admin, purchase.id)) ?? issued;
  }

  let step: PaymentStep = 'done';
  // A refund does not undo the payment in inFakt: the teacher corrects the invoice there.
  if (current.status === 'paid' || current.status === 'refunded') {
    step = await ensurePaidInInfakt(deps.admin, client, current, now);
  } else if (current.status === 'cancelled') {
    step = await withdrawFromInfakt(deps.admin, client, current, now);
  } else if (!isNewDocument) {
    // A document issued a moment ago cannot be paid yet: skip the read.
    step = await settleIfPaidInInfakt(deps.admin, client, current, now);
  }
  if (step !== 'done') return step;

  const latest = await loadPurchaseRecord(deps.admin, current.id);
  if (latest?.status === 'pending') await ensurePaymentLink(deps.admin, client, latest);
  await clearRecoveredFailure(deps.admin, latest ?? current);
  return 'synced';
}

/**
 * A document that exists and needed nothing more is `issued`, whatever failed
 * before. Not when the sale changed meanwhile ("Wpłata"): then a step is left.
 */
async function clearRecoveredFailure(admin: InvoiceDeps['admin'], purchase: PurchaseRecord) {
  if (purchase.invoice_status === 'issued' && !purchase.invoice_error) return;
  await admin
    .from('package_purchases')
    .update({ invoice_status: 'issued', invoice_error: null })
    .eq('id', purchase.id)
    .eq('status', purchase.status);
}

/**
 * A sale made before the parent was linked (or unlinked) still names the old
 * payer. One without a document yet follows the student's payer of today.
 */
export async function moveWaitingPurchases(
  admin: InvoiceDeps['admin'],
  sale: { studentId: string; payerId: string; teacherId: string | null }
): Promise<void> {
  let query = admin
    .from('package_purchases')
    .update({ payer_id: sale.payerId })
    .eq('student_id', sale.studentId)
    .in('status', ['pending', 'paid'])
    .in('invoice_status', [...OPEN_INVOICE_STATUSES])
    .is('infakt_invoice_id', null);
  if (sale.teacherId) query = query.eq('teacher_id', sale.teacherId);
  const { error } = await query;
  if (error) log.error('Failed to move waiting sales to the payer', { error });
}

/**
 * Issue every open sale of this payer that waited for "Dane do faktury".
 * `teacherId` limits it to one teacher's sales (null: every teacher, for an admin).
 */
export async function syncWaitingPurchases(
  deps: InvoiceDeps,
  payerId: string,
  teacherId: string | null
): Promise<void> {
  let query = deps.admin
    .from('package_purchases')
    .select('id')
    .eq('payer_id', payerId)
    .in('status', ['pending', 'paid'])
    .in('invoice_status', [...OPEN_INVOICE_STATUSES])
    .is('infakt_invoice_id', null);
  if (teacherId) query = query.eq('teacher_id', teacherId);
  const { data: waiting } = await query;
  for (const purchase of waiting ?? []) {
    await syncPurchaseInvoice(deps, purchase.id);
  }
}

/** The `invoice_status` a new sale starts with, given what this deployment can do. */
export function initialInvoiceStatus(invoicing: InvoiceDeps['invoicing']): 'pending' | 'skipped' {
  return invoicing.status === 'skipped' ? 'skipped' : 'pending';
}
