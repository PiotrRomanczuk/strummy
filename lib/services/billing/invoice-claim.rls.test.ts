/**
 * Two runs of the inFakt sync at once, against the real dev stack: only the
 * run that claims the sale calls inFakt. inFakt is a fake fetch (external
 * service: the only thing faked); the claim is Postgres' own row locking.
 *
 * @see lib/services/billing/invoice-claim.ts
 */
import { buildInfaktClient, infaktConfigSchema, INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import { createFakeFetch, documentFixture, type FakeReply } from '@/lib/invoicing/infakt-fixtures';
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
const PAY_LINK = { payment_link: 'https://pay.example.test/strummy-claim' };
const isDocumentCall = (url: string) => url.endsWith('/invoices.json');

describeIfRls('syncPurchaseInvoice claims the sale before calling inFakt', () => {
  let fx: TwoTeacherFixture;
  // Unique per run: infakt ids are unique across the shared stack.
  const base = 800_000 + Math.floor(Math.random() * 99_999) * 10;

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
  const seedPurchase = (values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      payer_id: fx.studentA1.id,
      description: 'RLS karnet claim',
      lesson_count: 4,
      amount_cents: 48000,
      invoice_status: 'pending',
      ...values,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { error } = await fx.service
      .from('billing_customers')
      .insert({ profile_id: fx.studentA1.id, infakt_client_id: String(base + 9) });
    if (error) throw new Error(`seed billing_customers failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup(); // billing rows cascade from the deleted profiles
  });

  it('issues one document when two runs start at the same time', async () => {
    const id = await seedPurchase();
    const doc = { ...documentFixture, id: base + 1, number: `${base + 1}/12/2026` };
    const runs = [0, 1].map(() =>
      fakeInfakt([
        { status: 201, body: doc },
        { status: 201, body: PAY_LINK },
      ])
    );

    const outcomes = await Promise.all(runs.map((run) => syncPurchaseInvoice(run.deps, id)));

    const documentCalls = runs.flatMap((run) => run.calls).filter((c) => isDocumentCall(c.url));
    expect(documentCalls).toHaveLength(1);
    expect([...outcomes].sort()).toEqual(['busy', 'synced']);
    expect(await purchaseRow(id)).toMatchObject({
      invoice_status: 'issued',
      infakt_invoice_id: String(doc.id),
      invoice_error: null,
    });
  });

  it('keeps a document it could not store claimed, so no run issues another', async () => {
    const taken = base + 2;
    // Another sale already holds that inFakt id: storing it here violates the unique key.
    await seedPurchase({ invoice_status: 'issued', infakt_invoice_id: String(taken) });
    const id = await seedPurchase();
    const run = fakeInfakt([{ status: 201, body: { ...documentFixture, id: taken } }]);

    expect(await syncPurchaseInvoice(run.deps, id)).toBe('failed');
    const row = await purchaseRow(id);
    expect(row).toMatchObject({ invoice_status: 'issuing', infakt_invoice_id: null });
    expect(String(row.invoice_error)).toMatch(new RegExp(`^orphan_document: inFakt id ${taken}`));

    const again = fakeInfakt([]);
    expect(await syncPurchaseInvoice(again.deps, id)).toBe('busy');
    expect(again.calls).toHaveLength(0);
  });

  it('does not overwrite another run’s claim with a configuration failure', async () => {
    const id = await seedPurchase({ invoice_status: 'issuing' });
    const invalid: InvoiceDeps = {
      admin: fx.service as InvoiceDeps['admin'],
      invoicing: { status: 'invalid', issues: ['vatRate: Required'] },
    };
    expect(await syncPurchaseInvoice(invalid, id)).toBe('failed');
    expect(await purchaseRow(id)).toMatchObject({ invoice_status: 'issuing', invoice_error: null });
  });

  // #3741: a "Ponów" after a 15 s timeout issued a second invoice.
  it('holds a sale whose create got no answer, so no run issues a second document', async () => {
    const id = await seedPurchase();
    const run = fakeInfakt([new Error('The operation was aborted due to timeout')]);

    expect(await syncPurchaseInvoice(run.deps, id)).toBe('failed');
    const row = await purchaseRow(id);
    expect(row).toMatchObject({ invoice_status: 'issuing', infakt_invoice_id: null });
    expect(String(row.invoice_error)).toBe('unknown_document: network');

    const again = fakeInfakt([]);
    expect(await syncPurchaseInvoice(again.deps, id)).toBe('busy');
    expect(again.calls).toHaveLength(0);
  });

  it('holds a sale whose create succeeded without a document id', async () => {
    const id = await seedPurchase();
    const run = fakeInfakt([{ status: 201, body: { ...documentFixture, id: null } }]);

    expect(await syncPurchaseInvoice(run.deps, id)).toBe('failed');
    expect(await purchaseRow(id)).toMatchObject({
      invoice_status: 'issuing',
      infakt_invoice_id: null,
      invoice_error: 'unknown_document: invalid_response: document without an id',
    });
    const again = fakeInfakt([]);
    expect(await syncPurchaseInvoice(again.deps, id)).toBe('busy');
    expect(again.calls).toHaveLength(0);
  });

  it('holds a sale after a 5xx, but releases it after a refusal (4xx)', async () => {
    const held = await seedPurchase();
    const gateway = fakeInfakt([{ status: 502, body: { error: 'bad gateway' } }]);
    expect(await syncPurchaseInvoice(gateway.deps, held)).toBe('failed');
    expect(await purchaseRow(held)).toMatchObject({
      invoice_status: 'issuing',
      invoice_error: 'unknown_document: HTTP 502',
    });

    const refused = await seedPurchase();
    const validation = fakeInfakt([{ status: 422, body: { error: 'invalid', errors: {} } }]);
    expect(await syncPurchaseInvoice(validation.deps, refused)).toBe('failed');
    const row = await purchaseRow(refused);
    expect(row.invoice_status).toBe('failed');
    expect(String(row.invoice_error)).toMatch(/^validation: /);
  });
});
