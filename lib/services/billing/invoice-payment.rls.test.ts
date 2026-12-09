/**
 * Payments between Strummy and inFakt on the real dev stack: a payment made
 * in inFakt credits the lessons exactly once, "Wpłata" marks the document
 * paid in inFakt, the webhook and the daily sync record what they find.
 * inFakt is a fake fetch with the shapes recorded in the sandbox.
 *
 * @see lib/services/billing/invoice-payment.ts
 */
import { buildInfaktClient, infaktConfigSchema, INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import {
  createFakeFetch,
  documentFixture,
  errorFixtures,
  type FakeReply,
} from '@/lib/invoicing/infakt-fixtures';
import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { handleInvoicePaid } from './infakt-webhook-event';
import { runBillingInvoicesJob, syncOpenPurchaseInvoices } from './invoice-reconcile';
import { syncPurchaseInvoice } from './invoice-sync';
import type { InvoiceDeps } from './invoicing';

const config = infaktConfigSchema.parse({
  apiKey: 'fake-key-not-real',
  baseUrl: INFAKT_SANDBOX_URL,
  documentKind: 'vat',
  vatRate: '23',
});
const NOW = new Date('2026-11-28T15:00:00Z');

describeIfRls('inFakt payments on the real database', () => {
  let fx: TwoTeacherFixture;
  let nextDocId = 600_000_000 + Math.floor(Math.random() * 9_999_999);

  const fakeInfakt = (replies: Array<FakeReply | Error>) => {
    const fake = createFakeFetch(replies);
    const client = buildInfaktClient(config, { fetch: fake.fetch });
    const deps: InvoiceDeps = {
      admin: fx.service as InvoiceDeps['admin'],
      invoicing: { status: 'ready', client },
      now: () => NOW,
    };
    return { deps, calls: fake.calls };
  };
  const doc = (id: number, extra: Record<string, unknown> = {}) => ({
    ...documentFixture,
    id,
    uuid: `rls-${id}`,
    ...extra,
  });
  const row = async (id: string) =>
    (await fx.service.from('package_purchases').select('*').eq('id', id).single()).data as Record<
      string,
      unknown
    >;
  const credits = async (purchaseId: string) =>
    (await fx.service.from('lesson_credit_entries').select('delta').eq('purchase_id', purchaseId))
      .data ?? [];
  /** A sale whose invoice is already issued in inFakt (`docId`), unpaid unless overridden. */
  const issuedSale = async (values: Record<string, unknown> = {}) => {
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
      ...values,
    });
    return { id, docId };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);
  afterAll(async () => {
    await fx?.cleanup(); // purchases and credits cascade from the deleted profiles
  });

  it('credits a payment made in inFakt exactly once, however often it is synced', async () => {
    const { id, docId } = await issuedSale();
    const paid = doc(docId, { status: 'paid', paid_date: '2026-11-27' });

    for (let run = 0; run < 2; run++) {
      const { deps } = fakeInfakt([{ status: 200, body: paid }]);
      expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
    }
    expect(await row(id)).toMatchObject({
      status: 'paid',
      payment_method: 'infakt',
      paid_at: '2026-11-27T12:00:00+00:00',
      invoice_status: 'issued',
    });
    expect(await credits(id)).toEqual([{ delta: 4 }]);
  });

  it('leaves an unpaid document unpaid, and a 5xx changes nothing', async () => {
    const { id, docId } = await issuedSale();
    const unpaid = fakeInfakt([{ status: 200, body: doc(docId) }]);
    expect(await syncPurchaseInvoice(unpaid.deps, id)).toBe('synced');
    const down = fakeInfakt([{ status: 503, body: { error: 'maintenance' } }]);
    expect(await syncPurchaseInvoice(down.deps, id)).toBe('unavailable');
    expect(await row(id)).toMatchObject({ status: 'pending', invoice_status: 'issued' });
    expect(await credits(id)).toEqual([]);
  });

  it('marks the document paid in inFakt after "Wpłata", with the same day', async () => {
    const { id, docId } = await issuedSale({
      status: 'paid',
      payment_method: 'cash',
      paid_at: '2026-11-26T18:30:00Z',
    });
    const { deps, calls } = fakeInfakt([{ status: 200, body: doc(docId) }, { status: 204 }]);
    expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
    expect(calls[1]).toMatchObject({
      method: 'POST',
      url: `${INFAKT_SANDBOX_URL}/invoices/${docId}/paid.json`,
      body: { paid_date: '2026-11-26' },
    });
  });

  it('keeps the document id when inFakt refuses "paid", and the daily sync retries', async () => {
    // Teacher B's own sale, so the scoped daily sync sees this one only.
    const { id, docId } = await issuedSale({
      teacher_id: fx.teacherB.id,
      status: 'paid',
      payment_method: 'transfer',
      paid_at: '2026-11-26T09:00:00Z',
    });
    const refused = fakeInfakt([
      { status: 200, body: doc(docId) },
      { status: 422, body: errorFixtures.validation },
    ]);
    expect(await syncPurchaseInvoice(refused.deps, id)).toBe('failed');
    expect(await row(id)).toMatchObject({
      invoice_status: 'failed',
      infakt_invoice_id: String(docId),
    });

    const daily = fakeInfakt([{ status: 200, body: doc(docId) }, { status: 204 }]);
    const report = await syncOpenPurchaseInvoices(daily.deps, { teacherId: fx.teacherB.id });
    expect(report).toMatchObject({ success: true, counts: { synced: 1, failed: 0 } });
    expect(await row(id)).toMatchObject({ invoice_status: 'issued', invoice_error: null });
  });

  it('records invoice_paid from the webhook by the document it re-reads', async () => {
    const { id, docId } = await issuedSale();
    const paid = doc(docId, { status: 'paid', paid_date: '2026-11-28' });
    // The webhook carries only the uuid; the handler reads the document, then the sync does.
    const first = fakeInfakt([
      { status: 200, body: paid },
      { status: 200, body: paid },
    ]);
    expect(await handleInvoicePaid(first.deps, `rls-${docId}`)).toBe('synced');
    expect(first.calls[0].url).toBe(`${INFAKT_SANDBOX_URL}/invoices/rls-${docId}.json`);
    expect(await row(id)).toMatchObject({ status: 'paid', payment_method: 'infakt' });

    // The same event delivered again changes nothing.
    const repeat = fakeInfakt([
      { status: 200, body: paid },
      { status: 200, body: paid },
    ]);
    expect(await handleInvoicePaid(repeat.deps, `rls-${docId}`)).toBe('synced');
    expect(await credits(id)).toEqual([{ delta: 4 }]);
  });

  it('ignores a paid document that no sale knows', async () => {
    const { deps } = fakeInfakt([{ status: 200, body: doc(nextDocId++, { status: 'paid' }) }]);
    expect(await handleInvoicePaid(deps, 'unknown-uuid')).toBe('ignored');
  });

  it('reports an incomplete configuration, and the job does nothing without inFakt', async () => {
    const invalid = await syncOpenPurchaseInvoices(
      {
        admin: fx.service as InvoiceDeps['admin'],
        invoicing: { status: 'invalid', issues: ['vatRate: Required'] },
      },
      { teacherId: fx.teacherA.id }
    );
    expect(invalid).toMatchObject({
      success: false,
      error: 'inFakt configuration is invalid: vatRate: Required',
      counts: { synced: 0, failed: 0 },
    });
    // The dispatcher's job reads this deployment's env, which has no INFAKT_API_KEY here.
    expect(await runBillingInvoicesJob()).toMatchObject({ success: true, skipped: true });
  });
});
