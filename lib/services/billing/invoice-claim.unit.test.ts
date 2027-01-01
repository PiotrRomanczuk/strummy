/**
 * @jest-environment node
 *
 * The claim logic of the inFakt sync with an in-memory table: each UPDATE
 * applies its filters and writes in one step, as one Postgres statement does.
 * The real row locking is proven in invoice-claim.rls.test.ts.
 */
import { buildInfaktClient, infaktConfigSchema, INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import { createFakeFetch, documentFixture } from '@/lib/invoicing/infakt-fixtures';

import { syncPurchaseInvoice } from './invoice-sync';
import type { InvoiceDeps } from './invoicing';

type Row = Record<string, unknown>;

/** Just the query-builder calls the sync makes, over plain arrays. */
function memoryAdmin(tables: Record<string, Row[]>, failWrites: (patch: Row) => boolean) {
  const from = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let patch: Row | null = null;
    const run = () => {
      if (patch && failWrites(patch)) return { data: null, error: { message: 'write refused' } };
      const rows = tables[table].filter((row) => filters.every((keep) => keep(row)));
      for (const row of rows) Object.assign(row, patch ?? {});
      return { data: rows.map((row) => ({ ...row })), error: null };
    };
    const builder = {
      select: () => builder,
      update: (values: Row) => ((patch = values), builder),
      eq: (col: string, value: unknown) => (filters.push((r) => r[col] === value), builder),
      neq: (col: string, value: unknown) => (filters.push((r) => r[col] !== value), builder),
      is: (col: string, value: unknown) => (filters.push((r) => r[col] === value), builder),
      in: (col: string, values: unknown[]) => (
        filters.push((r) => values.includes(r[col])),
        builder
      ),
      maybeSingle: async () => ({ data: run().data?.[0] ?? null, error: null }),
      then: (resolve: (value: ReturnType<typeof run>) => unknown) =>
        Promise.resolve().then(() => resolve(run())),
    };
    return builder;
  };
  return { from } as unknown as InvoiceDeps['admin'];
}

const config = infaktConfigSchema.parse({
  apiKey: 'fake-key-not-real',
  baseUrl: INFAKT_SANDBOX_URL,
  documentKind: 'vat',
  vatRate: 'zw',
  exemptionReasonId: 1,
});

const STUDENT = { id: 's1', parent_id: null };

const purchase = (): Row => ({
  id: 'p1',
  student_id: 's1',
  payer_id: 's1',
  description: 'Karnet 4',
  amount_cents: 48000,
  // Paid through inFakt: after issuing there is no payment step, only the document matters.
  status: 'paid',
  payment_method: 'infakt',
  due_on: null,
  invoice_status: 'pending',
  infakt_invoice_id: null,
  invoice_number: null,
  payment_url: null,
  invoice_error: null,
});

function setup(failWrites: (patch: Row) => boolean = () => false) {
  const tables = {
    package_purchases: [purchase()],
    billing_customers: [{ profile_id: 's1', infakt_client_id: '77' }],
    profiles: [STUDENT],
  };
  const admin = memoryAdmin(tables, failWrites);
  const run = () => {
    const fake = createFakeFetch([{ status: 201, body: documentFixture }]);
    const client = buildInfaktClient(config, { fetch: fake.fetch });
    return { deps: { admin, invoicing: { status: 'ready', client } } as InvoiceDeps, fake };
  };
  return { row: tables.package_purchases[0], run };
}

describe('syncPurchaseInvoice claim', () => {
  it('issues nothing when it cannot tell who pays, and leaves the sale for the next run', async () => {
    const row = purchase();
    const fake = createFakeFetch([]);
    const deps = {
      admin: memoryAdmin({ package_purchases: [row], profiles: [] }, () => false),
      invoicing: { status: 'ready', client: buildInfaktClient(config, { fetch: fake.fetch }) },
    } as InvoiceDeps;
    expect(await syncPurchaseInvoice(deps, 'p1')).toBe('unavailable');
    expect(fake.calls).toHaveLength(0);
    expect(row).toEqual(purchase());
  });

  it('lets only one of two concurrent runs issue the document', async () => {
    const { row, run } = setup();
    const [a, b] = [run(), run()];

    const outcomes = await Promise.all([
      syncPurchaseInvoice(a.deps, 'p1'),
      syncPurchaseInvoice(b.deps, 'p1'),
    ]);

    expect(a.fake.calls.length + b.fake.calls.length).toBe(1);
    expect([...outcomes].sort()).toEqual(['busy', 'synced']);
    expect(row).toMatchObject({ invoice_status: 'issued', infakt_invoice_id: '1001' });
  });

  it('keeps a document it could not store claimed and never issues it again', async () => {
    const { row, run } = setup((patch) => 'infakt_invoice_id' in patch);
    const first = run();
    expect(await syncPurchaseInvoice(first.deps, 'p1')).toBe('failed');
    expect(row.invoice_status).toBe('issuing');
    expect(row.invoice_error).toBe('orphan_document: inFakt id 1001, number 1/11/2026');

    const second = run();
    expect(await syncPurchaseInvoice(second.deps, 'p1')).toBe('busy');
    expect(second.fake.calls).toHaveLength(0);
  });

  it.each([
    ['"Wpłata"', { status: 'paid', payment_method: 'cash' }, 'POST', '/invoices/1001/paid.json'],
    ['"Anuluj"', { status: 'cancelled' }, 'GET', '/invoices/1001.json'],
  ])('acts on %s that lands while inFakt is issuing', async (_click, change, method, path) => {
    const row: Row = { ...purchase(), status: 'pending', payment_method: null };
    const fake = createFakeFetch([
      { status: 201, body: documentFixture },
      { status: 200, body: documentFixture },
      { status: 204 },
    ]);
    const fetch: typeof fake.fetch = async (url, init) => {
      if (init?.method === 'POST' && url.endsWith('/invoices.json')) Object.assign(row, change);
      return fake.fetch(url, init);
    };
    const deps = {
      admin: memoryAdmin(
        {
          package_purchases: [row],
          billing_customers: [{ profile_id: 's1', infakt_client_id: '77' }],
          profiles: [STUDENT],
        },
        () => false
      ),
      invoicing: { status: 'ready', client: buildInfaktClient(config, { fetch }) },
    } as InvoiceDeps;

    expect(await syncPurchaseInvoice(deps, 'p1')).toBe('synced');
    expect(fake.calls.at(-1)).toMatchObject({ method, url: `${INFAKT_SANDBOX_URL}${path}` });
    expect(row).toMatchObject({ ...change, invoice_status: 'issued', payment_url: null });
  });

  it('releases the claim when it cannot issue, so "Ponów" can claim it again', async () => {
    const row = purchase();
    const fake = createFakeFetch([]);
    const deps = {
      admin: memoryAdmin(
        { package_purchases: [row], billing_customers: [], profiles: [STUDENT] },
        () => false
      ),
      invoicing: { status: 'ready', client: buildInfaktClient(config, { fetch: fake.fetch }) },
    } as InvoiceDeps;
    expect(await syncPurchaseInvoice(deps, 'p1')).toBe('failed');
    expect(fake.calls).toHaveLength(0);
    expect(row).toMatchObject({ invoice_status: 'failed', infakt_invoice_id: null });
    expect(String(row.invoice_error)).toMatch(/^missing_buyer: /);
  });
});
