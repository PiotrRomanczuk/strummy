/**
 * @jest-environment node
 *
 * The daily inFakt catch-up goes through every sale and is a failure when one
 * of them is left with a step that did not work.
 */

import { syncOpenPurchaseInvoices } from './invoice-reconcile';
import { syncPurchaseInvoice } from './invoice-sync';
import type { InvoiceDeps } from './invoicing';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn() }),
}));
jest.mock('./invoice-sync', () => ({ syncPurchaseInvoice: jest.fn() }));

const sync = jest.mocked(syncPurchaseInvoice);

function deps(rows: { id: string }[]): InvoiceDeps {
  const query: Record<string, unknown> = { limit: async () => ({ data: rows, error: null }) };
  for (const method of ['select', 'neq', 'or', 'eq', 'order']) query[method] = () => query;
  return { admin: { from: () => query }, invoicing: { status: 'ready' } } as never;
}

beforeEach(() => jest.clearAllMocks());

it.each(['failed', 'unavailable'] as const)(
  'syncs the other sales and reports one that came back %s',
  async (outcome) => {
    sync.mockResolvedValueOnce(outcome).mockResolvedValueOnce('synced');

    const report = await syncOpenPurchaseInvoices(deps([{ id: 'a' }, { id: 'b' }]));

    expect(sync).toHaveBeenCalledTimes(2);
    expect(report).toMatchObject({
      success: false,
      error: '1 of 2 sales still need an inFakt step',
      counts: { synced: 1, [outcome]: 1 },
    });
  }
);

it('goes on after a sale whose sync throws', async () => {
  sync.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('synced');

  const report = await syncOpenPurchaseInvoices(deps([{ id: 'a' }, { id: 'b' }]));

  expect(report).toMatchObject({ success: false, counts: { failed: 1, synced: 1 } });
});

it('is a success when a sale is only busy', async () => {
  sync.mockResolvedValueOnce('busy');

  await expect(syncOpenPurchaseInvoices(deps([{ id: 'a' }]))).resolves.toMatchObject({
    success: true,
  });
});
