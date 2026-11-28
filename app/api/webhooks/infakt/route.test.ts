/**
 * @jest-environment node
 */
import crypto from 'crypto';
import { NextRequest } from 'next/server';

import { POST } from './route';

// The database is never reached in these cases: no INFAKT_API_KEY means the
// handler stops before reading anything (invoice_paid end to end runs on the
// dev stack in lib/services/billing/infakt-webhook-event.rls.test.ts).
jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn(() => ({})) }));

const SECRET = 'infakt_webhook_test_secret';
const sign = (rawBody: string, secret = SECRET) =>
  crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

function makeRequest(body: unknown, signature?: string | null) {
  const rawBody = typeof body === 'string' ? body : JSON.stringify(body);
  const value = signature === undefined ? sign(rawBody) : signature;
  return new NextRequest('https://strummy.online/api/webhooks/infakt', {
    method: 'POST',
    body: rawBody,
    headers: value === null ? {} : { 'x-infakt-signature': value },
  });
}

const paidEvent = {
  event: {
    name: 'invoice_paid',
    uuid: 'e-1',
    created_at: '2026-11-28T10:00:00Z',
    retry_counter: 0,
  },
  resource: { uuid: '0b1c2d3e-aaaa-bbbb-cccc-000000000001' },
};

describe('POST /api/webhooks/infakt', () => {
  const OLD_ENV = process.env;
  beforeEach(() => {
    process.env = { ...OLD_ENV, INFAKT_WEBHOOK_SECRET: SECRET };
    delete process.env.INFAKT_API_KEY;
  });
  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('echoes the verification code, unsigned, before any secret exists', async () => {
    delete process.env.INFAKT_WEBHOOK_SECRET;
    const res = await POST(makeRequest({ verification_code: '3e18cd8c' }, null));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ verification_code: '3e18cd8c' });
  });

  it('fails closed without a secret', async () => {
    delete process.env.INFAKT_WEBHOOK_SECRET;
    expect((await POST(makeRequest(paidEvent))).status).toBe(500);
  });

  it('refuses a missing or wrong signature', async () => {
    expect((await POST(makeRequest(paidEvent, null))).status).toBe(401);
    expect((await POST(makeRequest(paidEvent, sign('other body')))).status).toBe(401);
    expect((await POST(makeRequest(paidEvent, sign(JSON.stringify(paidEvent), 'x')))).status).toBe(
      401
    );
  });

  it('rejects a body that is not JSON', async () => {
    expect((await POST(makeRequest('not json'))).status).toBe(400);
  });

  it('acknowledges events it does not handle', async () => {
    const created = { ...paidEvent, event: { ...paidEvent.event, name: 'draft_invoice_created' } };
    const res = await POST(makeRequest(created));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ignored: 'draft_invoice_created' });
  });

  it('acknowledges invoice_paid on a deployment without inFakt', async () => {
    const res = await POST(makeRequest(paidEvent));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ outcome: 'ignored', event: 'e-1' });
  });
});
