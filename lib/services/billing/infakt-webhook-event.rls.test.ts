/**
 * The inFakt webhook end to end on the dev stack: a signed request to the
 * real route, the real database, and a fake inFakt answering the document
 * read (the external service: the only thing faked). Requests to the inFakt
 * sandbox go to the fake; Supabase keeps the real fetch.
 *
 * @see lib/services/billing/infakt-webhook-event.ts
 * @see app/api/webhooks/infakt/route.ts
 */
import crypto from 'crypto';
import { NextRequest } from 'next/server';

import { POST } from '@/app/api/webhooks/infakt/route';
import { INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import { createFakeFetch, documentFixture, type FakeReply } from '@/lib/invoicing/infakt-fixtures';
import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

const SECRET = 'infakt_webhook_rls_secret';
const sign = (rawBody: string) => crypto.createHmac('sha256', SECRET).update(rawBody).digest('hex');

function webhookRequest(body: unknown, isSigned = true) {
  const rawBody = JSON.stringify(body);
  return new NextRequest('https://strummy.online/api/webhooks/infakt', {
    method: 'POST',
    body: rawBody,
    headers: isSigned ? { 'x-infakt-signature': sign(rawBody) } : {},
  });
}

const paidEvent = (uuid: string) => ({
  event: { name: 'invoice_paid', uuid: `evt-${uuid}`, retry_counter: 0 },
  resource: { uuid },
});

describeIfRls('inFakt webhook on the real database', () => {
  const realFetch = global.fetch;
  let fx: TwoTeacherFixture;
  let nextDocId = 800_000_000 + Math.floor(Math.random() * 9_999_999);

  /** Answer inFakt with `replies`; every other request reaches the real network. */
  const routeInfakt = (replies: Array<FakeReply | Error>) => {
    const fake = createFakeFetch(replies);
    jest.spyOn(global, 'fetch').mockImplementation(((
      input: RequestInfo | URL,
      init?: RequestInit
    ) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.startsWith(INFAKT_SANDBOX_URL)) return realFetch(input, init);
      return fake.fetch(url, init as Parameters<typeof fake.fetch>[1]);
    }) as typeof fetch);
    return fake.calls;
  };
  const issuedSale = async () => {
    const docId = nextDocId++;
    const id = await seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      payer_id: fx.studentA1.id,
      description: 'RLS karnet 4',
      lesson_count: 4,
      amount_cents: 48000,
      invoice_status: 'issued',
      infakt_invoice_id: String(docId),
      invoice_number: `${docId}/RLS`,
      payment_url: 'https://pay.example.test/x',
    });
    return { id, docId };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  beforeEach(() => {
    Object.assign(process.env, {
      INFAKT_API_KEY: 'fake-key-not-real',
      INFAKT_API_URL: INFAKT_SANDBOX_URL,
      INFAKT_DOCUMENT_KIND: 'vat',
      INFAKT_VAT_RATE: 'zw',
      INFAKT_VAT_EXEMPTION_REASON_ID: '1',
      INFAKT_WEBHOOK_SECRET: SECRET,
    });
  });

  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith('INFAKT_')) delete process.env[key];
    }
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await fx?.cleanup(); // purchases and credits cascade from the deleted profiles
  });

  it('echoes the verification code inFakt sends before the webhook is active', async () => {
    const response = await POST(webhookRequest({ verification_code: 'abc123' }, false));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ verification_code: 'abc123' });
  });

  it('records a signed invoice_paid: the sale is paid and its lessons credited once', async () => {
    const { id, docId } = await issuedSale();
    const paid = { ...documentFixture, id: docId, status: 'paid', paid_date: '2026-11-28' };
    const calls = routeInfakt([
      { status: 200, body: paid },
      { status: 200, body: paid },
    ]);

    const response = await POST(webhookRequest(paidEvent(`rls-${docId}`)));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: 'synced', event: `evt-rls-${docId}` });
    expect(calls[0].url).toBe(`${INFAKT_SANDBOX_URL}/invoices/rls-${docId}.json`);

    const { data: sale } = await fx.service
      .from('package_purchases')
      .select('status, payment_method, paid_at')
      .eq('id', id)
      .single();
    expect(sale).toMatchObject({ status: 'paid', payment_method: 'infakt' });
    expect(sale?.paid_at).toEqual(expect.stringContaining('2026-11-28'));
    const { data: credits } = await fx.service
      .from('lesson_credit_entries')
      .select('delta, reason')
      .eq('purchase_id', id);
    expect(credits).toEqual([{ delta: 4, reason: 'purchase' }]);
  });

  it('answers 503 while inFakt is down, so inFakt delivers the event again', async () => {
    const { id, docId } = await issuedSale();
    routeInfakt([{ status: 503, body: 'Service Unavailable' }]);

    const response = await POST(webhookRequest(paidEvent(`rls-${docId}`)));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ outcome: 'unavailable' });
    const { data: sale } = await fx.service
      .from('package_purchases')
      .select('status')
      .eq('id', id)
      .single();
    expect(sale).toEqual({ status: 'pending' });
  });

  it('ignores a document inFakt does not return, and any event when inFakt is off', async () => {
    routeInfakt([{ status: 404, body: { error: 'Resource not found.' } }]);
    const missing = await POST(webhookRequest(paidEvent('rls-missing')));
    expect(missing.status).toBe(200);
    expect(await missing.json()).toMatchObject({ outcome: 'ignored' });

    delete process.env.INFAKT_API_KEY;
    const calls = routeInfakt([]);
    const off = await POST(webhookRequest(paidEvent('rls-off')));
    expect(off.status).toBe(200);
    expect(await off.json()).toMatchObject({ outcome: 'ignored' });
    expect(calls).toHaveLength(0);
  });
});
