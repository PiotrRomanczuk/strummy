/**
 * Two runs of the inFakt sync at once, against the real dev stack: only the
 * run that claims the sale calls inFakt. inFakt is a fake fetch (external
 * service: the only thing faked); the claim is Postgres' own row locking.
 *
 * @see lib/services/billing/invoice-claim.ts
 */
import { buildInfaktClient, infaktConfigSchema, INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import {
  createFakeFetch,
  documentFixture,
  type FakeReply,
  type RecordedCall,
} from '@/lib/invoicing/infakt-fixtures';
import {
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { syncPurchaseInvoice, syncWaitingPurchases } from './invoice-sync';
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
const requestsOf = (calls: RecordedCall[], documentId: number) =>
  calls.map(({ method, url }) =>
    `${method} ${url.replace(INFAKT_SANDBOX_URL, '')}`.replace(String(documentId), 'ID')
  );
const PAID_SALE_REQUESTS = [
  'POST /invoices.json',
  'GET /invoices/ID.json',
  'POST /invoices/ID/paid.json',
];

describeIfRls('syncPurchaseInvoice claims the sale before calling inFakt', () => {
  let fx: TwoTeacherFixture;
  // Unique per run: infakt ids are unique across the shared stack.
  const base = 800_000 + Math.floor(Math.random() * 99_999) * 10;

  /** `whileIssuing` runs after the claim, before inFakt answers the create. */
  const fakeInfakt = (
    replies: Array<FakeReply | Error>,
    whileIssuing: () => Promise<void> = async () => {}
  ) => {
    const fake = createFakeFetch(replies);
    const fetch: typeof fake.fetch = async (url, init) => {
      if (isDocumentCall(url)) await whileIssuing();
      return fake.fetch(url, init);
    };
    const client = buildInfaktClient(config, { fetch });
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
    const document = { ...documentFixture, id: taken, number: `${taken}/11/2026` };
    const run = fakeInfakt([{ status: 201, body: document }]);

    expect(await syncPurchaseInvoice(run.deps, id)).toBe('failed');
    // The teacher reads which document to look for in inFakt.
    expect(await purchaseRow(id)).toMatchObject({
      invoice_status: 'issuing',
      infakt_invoice_id: null,
      invoice_error: `orphan_document: inFakt id ${taken}, number ${document.number}`,
    });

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

  it.each([
    // PostgREST refuses a table that does not exist.
    ['the read fails', () => fx.service.from('rls_no_such_table')],
    [
      'no profile comes back',
      () => ({
        select: (columns: string) => fx.service.from('profiles').select(columns).is('id', null),
      }),
    ],
  ])('issues nothing and leaves the sale alone when it asks who pays and %s', async (_, lookup) => {
    const id = await seedPurchase();
    const before = await purchaseRow(id);
    const { deps, calls } = fakeInfakt([]);
    const from = (table: string) => (table === 'profiles' ? lookup() : fx.service.from(table));

    const admin = { from } as unknown as InvoiceDeps['admin'];
    expect(await syncPurchaseInvoice({ ...deps, admin }, id)).toBe('unavailable');
    expect(calls).toHaveLength(0);
    expect(before).toMatchObject({ id, invoice_status: 'pending' });
    expect(await purchaseRow(id)).toEqual(before);
  });

  it.each([
    [
      '"Wpłata"',
      3,
      { status: 'paid', payment_method: 'cash', paid_at: '2026-12-02T10:00:00+00:00' },
      PAID_SALE_REQUESTS,
    ],
    ['"Anuluj"', 4, { status: 'cancelled' }, ['POST /invoices.json', 'GET /invoices/ID.json']],
  ])('acts on %s that lands while inFakt is issuing', async (_click, offset, change, requests) => {
    const id = await seedPurchase();
    const doc = { ...documentFixture, id: base + offset };
    const { deps, calls } = fakeInfakt(
      [{ status: 201, body: doc }, { status: 200, body: doc }, { status: 204 }],
      async () => {
        expect(await purchaseRow(id)).toMatchObject({ invoice_status: 'issuing' });
        await updateRow(fx.service, 'package_purchases', id, change);
      }
    );

    expect(await syncPurchaseInvoice(deps, id)).toBe('synced');
    expect(requestsOf(calls, doc.id)).toEqual(requests);
    expect(await purchaseRow(id)).toMatchObject({
      ...change,
      invoice_status: 'issued',
      infakt_invoice_id: String(doc.id),
      payment_url: null,
    });
  });

  it('issues the waiting document of a sale that is already paid, and marks it paid in inFakt', async () => {
    // Student B1 has no other sale here, so the sweep finds this one only.
    const payer = fx.studentB1.id;
    const buyer = await fx.service
      .from('billing_customers')
      .insert({ profile_id: payer, infakt_client_id: String(base + 8) });
    expect(buyer.error).toBeNull();
    const paid = { status: 'paid', payment_method: 'cash', paid_at: '2026-12-02T10:00:00+00:00' };
    const sale = { teacher_id: fx.teacherB.id, student_id: payer, payer_id: payer };
    const id = await seedPurchase({ ...sale, ...paid });
    const doc = { ...documentFixture, id: base + 5 };
    const { deps, calls } = fakeInfakt([
      { status: 201, body: doc },
      { status: 200, body: doc },
      { status: 204 },
    ]);

    await syncWaitingPurchases(deps, { payerId: payer, studentId: payer }, fx.teacherB.id);

    expect(requestsOf(calls, doc.id)).toEqual(PAID_SALE_REQUESTS);
    expect(await purchaseRow(id)).toMatchObject({
      ...paid,
      invoice_status: 'issued',
      infakt_invoice_id: String(doc.id),
      invoice_error: null,
    });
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
