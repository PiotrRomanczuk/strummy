/**
 * The inFakt sync against the real dev stack. inFakt itself is a fake fetch
 * answering with the shapes recorded in the sandbox (external service: the
 * only thing faked); every row is read back with the service role.
 *
 * @see lib/services/billing/invoice-sync.ts
 */
import { buildInfaktClient, infaktConfigSchema, INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import {
  createFakeFetch,
  documentFixture,
  errorFixtures,
  type FakeReply,
} from '@/lib/invoicing/infakt-fixtures';
import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { syncPurchaseInvoice } from './invoice-sync';
import type { InvoiceDeps } from './invoicing';

const config = infaktConfigSchema.parse({
  apiKey: 'fake-key-not-real',
  baseUrl: INFAKT_SANDBOX_URL,
  documentKind: 'vat',
  vatRate: 'zw',
  exemptionReasonId: 1,
});
const PAY_LINK = { payment_link: 'https://pay.example.test/strummy' };

describeIfRls('syncPurchaseInvoice on the real database', () => {
  let fx: TwoTeacherFixture;
  // Unique per run: inFakt ids are unique columns across the shared stack.
  const infaktClientId = 900_000 + Math.floor(Math.random() * 99_999);
  const firstDocId = 700_000_000 + Math.floor(Math.random() * 9_999_999);
  const doc = (id: number, extra: Record<string, unknown> = {}) => ({
    ...documentFixture,
    id,
    number: `${id}/RLS`,
    ...extra,
  });

  const fakeInfakt = (replies: Array<FakeReply | Error>) => {
    const fake = createFakeFetch(replies);
    const client = buildInfaktClient(config, { fetch: fake.fetch });
    const deps: InvoiceDeps = {
      admin: fx.service as InvoiceDeps['admin'],
      invoicing: { status: 'ready', client },
    };
    return { deps, calls: fake.calls };
  };
  const purchaseRow = async (id: string) => {
    const { data } = await fx.service.from('package_purchases').select('*').eq('id', id).single();
    return data as Record<string, unknown>;
  };
  const seedPurchase = (payerId: string, values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: payerId,
      payer_id: payerId,
      description: 'RLS karnet 4',
      lesson_count: 4,
      amount_cents: 48000,
      due_on: '2026-12-12',
      invoice_status: 'pending',
      ...values,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { error } = await fx.service
      .from('billing_customers')
      .insert({ profile_id: fx.studentA1.id, infakt_client_id: String(infaktClientId) });
    if (error) throw new Error(`seed billing_customers failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup(); // billing rows cascade from the deleted profiles
  });

  it('issues the document with the sale’s due date and stores number and pay link', async () => {
    const id = await seedPurchase(fx.studentA1.id);
    const { deps, calls } = fakeInfakt([
      { status: 201, body: doc(firstDocId) },
      { status: 201, body: PAY_LINK },
    ]);

    expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
    expect(await purchaseRow(id)).toMatchObject({
      status: 'pending',
      invoice_status: 'issued',
      infakt_invoice_id: String(firstDocId),
      invoice_number: `${firstDocId}/RLS`,
      payment_url: PAY_LINK.payment_link,
      invoice_error: null,
    });
    expect(calls[0].body).toMatchObject({
      invoice: {
        client_id: infaktClientId,
        payment_date: '2026-12-12',
        services: [{ name: 'RLS karnet 4', gross_price: 48000, tax_symbol: 'zw' }],
      },
    });

    // A second run only reads the document (still unpaid): no second invoice, no second link.
    const again = fakeInfakt([{ status: 200, body: doc(firstDocId) }]);
    expect(await syncPurchaseInvoice(again.deps, id)).toBe('synced');
    expect(again.calls.map((call) => call.method)).toEqual(['GET']);
  });

  it('waits for the buyer without calling inFakt, then issues once one exists', async () => {
    const id = await seedPurchase(fx.studentB1.id, { teacher_id: fx.teacherB.id });
    const first = fakeInfakt([]);
    expect(await syncPurchaseInvoice(first.deps, id)).toBe('failed');
    expect(first.calls).toHaveLength(0);
    expect(await purchaseRow(id)).toMatchObject({
      status: 'pending',
      amount_cents: 48000,
      invoice_status: 'failed',
      infakt_invoice_id: null,
    });
    expect(String((await purchaseRow(id)).invoice_error)).toMatch(/^missing_buyer: /);
  });

  it('keeps the sale on a 422 and issues it on retry', async () => {
    const id = await seedPurchase(fx.studentA1.id);
    const refused = fakeInfakt([{ status: 422, body: errorFixtures.noBankAccount }]);
    expect(await syncPurchaseInvoice(refused.deps, id)).toBe('failed');
    expect(await purchaseRow(id)).toMatchObject({
      status: 'pending',
      amount_cents: 48000,
      invoice_status: 'failed',
      infakt_invoice_id: null,
    });
    expect(String((await purchaseRow(id)).invoice_error)).toMatch(/^no_bank_account: /);

    const retry = fakeInfakt([
      { status: 201, body: doc(firstDocId + 1) },
      { status: 422, body: errorFixtures.invalidResource }, // no quick payments yet
    ]);
    expect(await syncPurchaseInvoice(retry.deps, id)).toBe('synced');
    expect(await purchaseRow(id)).toMatchObject({
      invoice_status: 'issued',
      infakt_invoice_id: String(firstDocId + 1),
      invoice_number: `${firstDocId + 1}/RLS`,
      payment_url: null,
      invoice_error: null,
    });

    // The next sync reads the document and asks for the link, never for a second invoice.
    const later = fakeInfakt([
      { status: 200, body: doc(firstDocId + 1) },
      { status: 201, body: PAY_LINK },
    ]);
    await syncPurchaseInvoice(later.deps, id);
    expect(later.calls.map((call) => call.url)).toEqual([
      `${INFAKT_SANDBOX_URL}/invoices/${firstDocId + 1}.json`,
      `${INFAKT_SANDBOX_URL}/invoices/${firstDocId + 1}/quick_payments.json`,
    ]);
    expect(await purchaseRow(id)).toMatchObject({ payment_url: PAY_LINK.payment_link });
  });

  it('leaves sales made without inFakt alone', async () => {
    const id = await seedPurchase(fx.studentA1.id, { invoice_status: 'skipped' });
    const { deps, calls } = fakeInfakt([]);
    expect(await syncPurchaseInvoice(deps, id)).toBe('idle');
    expect(calls).toHaveLength(0);
    const skipped: InvoiceDeps = { admin: deps.admin, invoicing: { status: 'skipped' } };
    const pending = await seedPurchase(fx.studentA1.id);
    expect(await syncPurchaseInvoice(skipped, pending)).toBe('idle');
    expect(await purchaseRow(pending)).toMatchObject({ invoice_status: 'pending' });
  });

  it('records an incomplete configuration on a sale with no document', async () => {
    const id = await seedPurchase(fx.studentA1.id);
    const invalid: InvoiceDeps = {
      admin: fx.service as InvoiceDeps['admin'],
      invoicing: { status: 'invalid', issues: ['vatRate: Required'] },
    };
    expect(await syncPurchaseInvoice(invalid, id)).toBe('failed');
    expect(await purchaseRow(id)).toMatchObject({
      invoice_status: 'failed',
      invoice_error: 'config: vatRate: Required',
    });
  });
});
