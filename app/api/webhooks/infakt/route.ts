import { NextRequest, NextResponse } from 'next/server';

import { verifyInfaktSignature } from '@/lib/invoicing';
import { logger } from '@/lib/logger';
import { handleInvoicePaid, readWebhookBody } from '@/lib/services/billing/infakt-webhook-event';
import { infaktWebhookSecret, invoicingFromEnv } from '@/lib/services/billing/invoicing';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * inFakt webhook (configured in the inFakt app: Ustawienia → Inne opcje →
 * Webhooki, event `invoice_paid`, "without confidential data").
 *
 * - `{verification_code}`: inFakt checks the address before the webhook is
 *   active, and before its secret exists — echo the code back.
 * - Every event is signed: HMAC-SHA256 of the raw body in `X-Infakt-Signature`.
 *   No secret configured → 500 (fail closed); a bad signature → 401.
 * - `invoice_paid`: the document is re-read from the API and the sale synced.
 *   inFakt waits 5 s and retries any non-2xx, so a retryable inFakt failure
 *   answers 503 and everything else 200 (the daily sync catches up anyway).
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const parsed = readWebhookBody(body);
    if (parsed.kind === 'verification') {
      return NextResponse.json({ verification_code: parsed.code }, { status: 200 });
    }

    const secret = infaktWebhookSecret();
    if (!secret) {
      logger.error('[inFakt Webhook] INFAKT_WEBHOOK_SECRET is not configured; request rejected');
      return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
    }
    const signature = req.headers.get('x-infakt-signature');
    if (!verifyInfaktSignature({ rawBody, signature, secret })) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    if (parsed.kind === 'invalid') {
      return NextResponse.json({ error: 'Unrecognised payload' }, { status: 400 });
    }
    if (parsed.name !== 'invoice_paid' || parsed.ref === null) {
      return NextResponse.json({ ignored: parsed.name }, { status: 200 });
    }

    const deps = { admin: createAdminClient(), invoicing: invoicingFromEnv() };
    const outcome = await handleInvoicePaid(deps, parsed.ref);
    const status = outcome === 'unavailable' ? 503 : 200;
    return NextResponse.json({ outcome, event: parsed.eventUuid }, { status });
  } catch (err: unknown) {
    logger.error('[inFakt Webhook Error]:', err);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
