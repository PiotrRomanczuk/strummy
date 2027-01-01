import { z } from 'zod';

import { createLogger } from '@/lib/logger';

import { syncPurchaseInvoice } from './invoice-sync';
import type { InvoiceDeps } from './invoicing';

const log = createLogger('infakt-webhook');

const verificationSchema = z.object({ verification_code: z.string().min(1).max(256) });

const eventSchema = z.object({
  event: z.object({ name: z.string(), uuid: z.string().nullish() }),
  // "Without confidential data" sends only the uuid; full data sends the id too.
  resource: z.object({ id: z.number().int().nullish(), uuid: z.string().nullish() }).nullish(),
});

export type WebhookBody =
  | { kind: 'verification'; code: string }
  | { kind: 'event'; name: string; eventUuid: string | null; ref: number | string | null }
  | { kind: 'invalid' };

/** inFakt sends two shapes: `{verification_code}` when the address is checked, then events. */
export function readWebhookBody(body: unknown): WebhookBody {
  const verification = verificationSchema.safeParse(body);
  if (verification.success)
    return { kind: 'verification', code: verification.data.verification_code };
  const event = eventSchema.safeParse(body);
  if (!event.success) return { kind: 'invalid' };
  const { resource } = event.data;
  return {
    kind: 'event',
    name: event.data.event.name,
    eventUuid: event.data.event.uuid ?? null,
    ref: resource?.id ?? resource?.uuid ?? null,
  };
}

export type InvoicePaidOutcome = 'synced' | 'ignored' | 'failed' | 'unavailable';

/**
 * `invoice_paid` says only that something changed. The document is read back
 * from the API (never trusted from the body), its numeric id finds the sale,
 * and the ordinary sync records the payment — idempotent, so a repeated
 * delivery of the same event changes nothing.
 */
export async function handleInvoicePaid(
  deps: InvoiceDeps,
  ref: number | string
): Promise<InvoicePaidOutcome> {
  if (deps.invoicing.status !== 'ready') {
    log.warn('invoice_paid arrived but inFakt is not configured here', {
      status: deps.invoicing.status,
    });
    return 'ignored';
  }
  const document = await deps.invoicing.client.getDocument(ref);
  if (!document.ok) {
    if (document.error.isRetryable) return 'unavailable';
    log.warn('invoice_paid for a document inFakt does not return', { kind: document.error.kind });
    return 'ignored';
  }
  if (document.value.id === null) return 'ignored';

  const { data: purchase, error } = await deps.admin
    .from('package_purchases')
    .select('id')
    .eq('infakt_invoice_id', String(document.value.id))
    .maybeSingle();
  if (error) {
    log.error('Could not look up the sale of a paid invoice', { error });
    return 'unavailable'; // answered 503, so inFakt delivers the event again
  }
  if (!purchase) return 'ignored'; // an invoice issued outside Strummy

  const outcome = await syncPurchaseInvoice(deps, purchase.id);
  if (outcome === 'unavailable') return 'unavailable';
  return outcome === 'failed' ? 'failed' : 'synced';
}
