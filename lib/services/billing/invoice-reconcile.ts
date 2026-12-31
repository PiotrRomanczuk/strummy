import 'server-only';

import { batchOutcome } from '@/lib/cron/job-outcome';
import { createLogger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';

import { syncPurchaseInvoice, type SyncOutcome } from './invoice-sync';
import { invoicingFromEnv, type InvoiceDeps } from './invoicing';

const log = createLogger('invoice-reconcile');

/** One dispatcher run stays well inside its 60 s budget. */
const BATCH_SIZE = 50;

/**
 * PostgREST `or`: a live sale with an open invoice or payment, a refunded one whose document has a step
 * left (without a document nothing will ever be issued, so it must not fill the batch day after day),
 * or a withdrawn one still payable.
 */
const OWES_A_STEP = [
  'status.eq.pending',
  'and(status.eq.paid,invoice_status.in.(pending,failed))',
  'and(status.eq.refunded,infakt_invoice_id.not.is.null,invoice_status.in.(pending,failed))',
  'and(status.eq.cancelled,payment_url.not.is.null)',
].join(',');

export type ReconcileReport = {
  success: boolean;
  skipped?: boolean;
  error?: string;
  counts: Record<SyncOutcome, number>;
};

const emptyCounts = (): Record<SyncOutcome, number> => ({
  idle: 0,
  synced: 0,
  failed: 0,
  unavailable: 0,
  busy: 0,
  not_found: 0,
});

/**
 * The daily catch-up behind the webhook (inFakt switches a webhook off after
 * 11 failed deliveries): every sale whose invoice still needs a step — not
 * issued yet, failed, paid here but not in inFakt, issued and unpaid, or
 * withdrawn with a live payment link — gets one sync, oldest first.
 * A failure is recorded on its sale; the other sales still get their step, and
 * the job then answers `success: false`. A busy sale is not a failure.
 */
export async function syncOpenPurchaseInvoices(
  deps: InvoiceDeps,
  /** One teacher's sales only (tests on the shared dev stack); the job takes all. */
  scope: { teacherId?: string } = {}
): Promise<ReconcileReport> {
  const counts = emptyCounts();
  if (deps.invoicing.status === 'skipped') return { success: true, skipped: true, counts };
  if (deps.invoicing.status === 'invalid') {
    return {
      success: false,
      error: `inFakt configuration is invalid: ${deps.invoicing.issues.join('; ')}`,
      counts,
    };
  }

  let query = deps.admin
    .from('package_purchases')
    .select('id')
    .neq('invoice_status', 'skipped')
    .or(OWES_A_STEP);
  if (scope.teacherId) query = query.eq('teacher_id', scope.teacherId);
  const { data, error } = await query.order('created_at', { ascending: true }).limit(BATCH_SIZE);
  if (error) {
    log.error('Failed to list sales waiting for inFakt', { error });
    return { success: false, error: 'Failed to list sales waiting for inFakt', counts };
  }

  for (const { id } of data ?? []) {
    try {
      counts[await syncPurchaseInvoice(deps, id)] += 1;
    } catch (error) {
      log.error('Invoice sync threw', error, { purchaseId: id });
      counts.failed += 1;
    }
  }
  if (counts.failed + counts.unavailable + counts.busy > 0)
    log.warn('Some invoices still need a step', counts);
  const unfinished = counts.failed + counts.unavailable;
  return {
    ...batchOutcome(unfinished, data?.length ?? 0, 'sales still need an inFakt step'),
    counts,
  };
}

/** The dispatcher's daily job: this deployment's inFakt, the service-role database. */
export function runBillingInvoicesJob(): Promise<ReconcileReport> {
  return syncOpenPurchaseInvoices({ admin: createAdminClient(), invoicing: invoicingFromEnv() });
}
