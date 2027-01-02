/**
 * Payments between Strummy and inFakt on the real dev stack: a payment made
 * in inFakt credits the lessons exactly once, "Wpłata" marks the document
 * paid in inFakt, the webhook and the daily sync record what they find.
 * inFakt is a fake fetch with the shapes recorded in the sandbox.
 *
 * @see lib/services/billing/invoice-payment.ts
 */
import { randomUUID } from 'crypto';

import { buildInfaktClient, infaktConfigSchema, INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import {
  createFakeFetch,
  documentFixture,
  errorFixtures,
  type FakeReply,
} from '@/lib/invoicing/infakt-fixtures';
import {
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  signInAs,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { handleInvoicePaid } from './infakt-webhook-event';
import { runBillingInvoicesJob, syncOpenPurchaseInvoices } from './invoice-reconcile';
import { settlePurchase } from './invoice-settle';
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

    const first = fakeInfakt([{ status: 200, body: paid }]);
    expect(await syncPurchaseInvoice(first.deps, id)).toBe('synced');
    // inFakt knows of the payment it reported: a later run has nothing to ask or to mark.
    const later = fakeInfakt([]);
    expect(await syncPurchaseInvoice(later.deps, id)).toBe('synced');
    expect(later.calls).toEqual([]);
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

  describe('a withdrawn sale whose invoice is still in inFakt', () => {
    const withdrawn = (values: Record<string, unknown> = {}) =>
      issuedSale({ teacher_id: fx.teacherB.id, status: 'cancelled', ...values });

    it('turns the payment link off, and later runs have nothing left to do', async () => {
      const { id, docId } = await withdrawn();
      const { deps, calls } = fakeInfakt([{ status: 200, body: doc(docId) }, { status: 204 }]);
      expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
      expect(calls[1]).toMatchObject({
        method: 'DELETE',
        url: `${INFAKT_SANDBOX_URL}/invoices/${docId}/quick_payments.json`,
      });
      expect(await row(id)).toMatchObject({ status: 'cancelled', payment_url: null });

      const daily = fakeInfakt([]);
      const report = await syncOpenPurchaseInvoices(daily.deps, { teacherId: fx.teacherB.id });
      expect(report.counts).toMatchObject({ synced: 0, failed: 0, unavailable: 0 });
    });

    it('keeps the link on record when inFakt is down, so the daily sync turns it off', async () => {
      const { id, docId } = await withdrawn();
      const down = fakeInfakt([{ status: 200, body: doc(docId) }, { status: 503 }]);
      expect(await syncPurchaseInvoice(down.deps, id)).toBe('unavailable');
      expect((await row(id)).payment_url).not.toBeNull();

      const daily = fakeInfakt([{ status: 200, body: doc(docId) }, { status: 204 }]);
      const report = await syncOpenPurchaseInvoices(daily.deps, { teacherId: fx.teacherB.id });
      expect(report.counts).toMatchObject({ synced: 1 });
      expect((await row(id)).payment_url).toBeNull();
    });

    it('shows a refusal that will not pass by itself, with "Ponów"', async () => {
      const { id, docId } = await withdrawn();
      const { deps } = fakeInfakt([
        { status: 200, body: doc(docId) },
        { status: 422, body: errorFixtures.invalidResource },
      ]);
      expect(await syncPurchaseInvoice(deps, id)).toBe('failed');
      const sale = await row(id);
      expect(sale).toMatchObject({ status: 'cancelled', invoice_status: 'failed' });
      expect(sale.payment_url).not.toBeNull();
      expect(String(sale.invoice_error)).toMatch(/^validation: /);
      // Later tests run the daily sync for teacher B: leave no link it would retry.
      await fx.service.from('package_purchases').update({ payment_url: null }).eq('id', id);
    });

    it('treats an invoice deleted in inFakt as withdrawn', async () => {
      const { id } = await withdrawn();
      const { deps } = fakeInfakt([{ status: 404, body: errorFixtures.notFound }]);
      expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
      expect(await row(id)).toMatchObject({ status: 'cancelled', payment_url: null });
    });

    it('records money that arrives anyway: the sale is paid and credited once', async () => {
      const { id, docId } = await withdrawn({ payment_url: null });
      const paid = doc(docId, { status: 'paid', paid_date: '2026-11-28' });
      for (let delivery = 0; delivery < 2; delivery++) {
        const { deps } = fakeInfakt([
          { status: 200, body: paid },
          { status: 200, body: paid },
        ]);
        expect(await handleInvoicePaid(deps, docId)).toBe('synced');
      }
      expect(await row(id)).toMatchObject({ status: 'paid', payment_method: 'infakt' });
      expect(await credits(id)).toEqual([{ delta: 4 }]);
    });
  });

  it('finds a "Wpłata" whose process died before inFakt heard of it', async () => {
    const { id, docId } = await issuedSale({ teacher_id: fx.teacherB.id });
    // Only the database half of "Wpłata" runs; the inFakt half never starts.
    await settlePurchase(fx.service as InvoiceDeps['admin'], {
      purchaseId: id,
      method: 'cash',
      paidAt: '2026-11-26T18:30:00Z',
      actorId: fx.teacherB.id,
    });

    const daily = fakeInfakt([{ status: 200, body: doc(docId) }, { status: 204 }]);
    await syncOpenPurchaseInvoices(daily.deps, { teacherId: fx.teacherB.id });
    expect(daily.calls[1]).toMatchObject({ method: 'POST', body: { paid_date: '2026-11-26' } });
    expect(await row(id)).toMatchObject({ status: 'paid', invoice_status: 'issued' });
  });

  describe('a refunded sale', () => {
    const refunded = {
      status: 'refunded',
      payment_method: 'cash',
      paid_at: '2026-11-26T18:30:00Z',
      refunded_at: NOW.toISOString(),
      refunded_cents: 12000,
    };

    it('without a document needs nothing: no run issues one and the daily sync skips it', async () => {
      const values = { ...refunded, infakt_invoice_id: null, payment_url: null };
      const { id } = await issuedSale({
        ...values,
        teacher_id: fx.teacherB.id,
        invoice_status: 'failed',
      });
      const { deps, calls } = fakeInfakt([]);
      expect(await syncPurchaseInvoice(deps, id)).toBe('idle');
      const report = await syncOpenPurchaseInvoices(deps, { teacherId: fx.teacherB.id });
      expect(report.counts).toMatchObject({ idle: 0, busy: 0, synced: 0 });
      expect(calls).toHaveLength(0);
      expect(await row(id)).toMatchObject({ status: 'refunded', infakt_invoice_id: null });
    });

    it('with a document is still marked paid in inFakt, and stays refunded', async () => {
      const { id, docId } = await issuedSale({
        ...refunded,
        teacher_id: fx.teacherB.id,
        invoice_status: 'pending',
      });
      const daily = fakeInfakt([{ status: 200, body: doc(docId) }, { status: 204 }]);
      const report = await syncOpenPurchaseInvoices(daily.deps, { teacherId: fx.teacherB.id });
      expect(report.counts).toMatchObject({ synced: 1 });
      expect(daily.calls[1]).toMatchObject({ method: 'POST', body: { paid_date: '2026-11-26' } });
      expect(await row(id)).toMatchObject({ status: 'refunded', invoice_status: 'issued' });
    });
  });

  it('credits a sale that was left paid without its lessons', async () => {
    const { id } = await issuedSale({ status: 'paid', payment_method: 'cash', paid_at: NOW });
    const settle = () =>
      settlePurchase(fx.service as InvoiceDeps['admin'], {
        purchaseId: id,
        method: 'cash',
        paidAt: NOW.toISOString(),
        actorId: null,
      });
    await settle();
    await settle();
    expect(await credits(id)).toEqual([{ delta: 4 }]);
  });

  it('marks nothing paid when the credit cannot be written', async () => {
    const { id } = await issuedSale();
    // An actor that does not exist breaks the ledger's foreign key, after the sale's own update.
    const result = await settlePurchase(fx.service as InvoiceDeps['admin'], {
      purchaseId: id,
      method: 'cash',
      paidAt: NOW.toISOString(),
      actorId: randomUUID(),
    });
    expect(result).toHaveProperty('error');
    expect(await row(id)).toMatchObject({ status: 'pending', paid_at: null });
    expect(await credits(id)).toEqual([]);
  });

  it('keeps settling away from signed-in users', async () => {
    const { id } = await issuedSale();
    const teacher = await signInAs(fx.teacherA.email, fx.teacherA.password);
    const { error } = await teacher.rpc('settle_package_purchase', {
      p_purchase_id: id,
      p_method: 'cash',
      p_paid_at: NOW.toISOString(),
    });
    expect(error?.code).toBe('42501');
    expect(await row(id)).toMatchObject({ status: 'pending' });
  });

  it('goes on to the next sale after one whose sync threw, and says so', async () => {
    const teacher_id = fx.teacherB.id;
    const first = await issuedSale({ teacher_id, created_at: '2026-11-01T10:00:00Z' });
    const second = await issuedSale({ teacher_id, created_at: '2026-11-02T10:00:00Z' });
    const { deps } = fakeInfakt([
      { status: 200, body: doc(second.docId, { status: 'paid', paid_date: '2026-11-27' }) },
    ]);
    const now = jest
      .fn(() => NOW)
      .mockImplementationOnce(() => {
        throw new Error('clock is broken');
      });

    const report = await syncOpenPurchaseInvoices({ ...deps, now }, { teacherId: teacher_id });

    expect(report).toMatchObject({ success: false, counts: { failed: 1, synced: 1 } });
    expect(await row(first.id)).toMatchObject({ status: 'pending' });
    expect(await row(second.id)).toMatchObject({ status: 'paid' });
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
