/**
 * @jest-environment node
 */

import { NextRequest } from 'next/server';
import { GET } from './route';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: (_request: unknown, handler: () => Promise<Response>) => handler(),
}));
jest.mock('@/lib/logger', () => ({ createLogger: () => ({ error: jest.fn() }) }));

let mockRows: { status: string; notification_type: string; created_at: string }[];
let mockError: { message: string } | null;

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    const query: Record<string, unknown> = {
      // Like PostgREST with max_rows = 1000.
      range: async (from: number, to: number) =>
        mockError
          ? { data: null, error: mockError }
          : { data: mockRows.slice(from, Math.min(to + 1, from + 1000)), error: null },
      // The query as it is awaited without a range: one capped page.
      then: (resolve: (value: unknown) => unknown) =>
        resolve({ data: mockError ? null : mockRows.slice(0, 1000), error: mockError }),
    };
    for (const method of ['select', 'gte', 'order']) query[method] = () => query;
    return { from: () => query };
  },
}));

const get = () => GET(new NextRequest('http://localhost/api/admin/notification-analytics?days=30'));

beforeEach(() => {
  mockError = null;
  mockRows = Array.from({ length: 1500 }, (_, index) => ({
    status: index < 1200 ? 'sent' : 'failed',
    notification_type: 'lesson_recap',
    created_at: index < 1000 ? '2026-12-01T10:00:00Z' : '2026-12-02T10:00:00Z',
  }));
});

it('counts every row, past the size of one page', async () => {
  const response = await get();

  await expect(response.json()).resolves.toMatchObject({
    totalSent: 1500,
    successRate: 80,
    failureRate: 20,
    sentByType: { lesson_recap: 1500 },
    sentByDay: [
      { date: '2026-12-01', count: 1000 },
      { date: '2026-12-02', count: 500 },
    ],
  });
});

it('answers 500 with a fixed text when the log cannot be read', async () => {
  mockError = { message: 'statement timeout' };

  const response = await get();

  expect(response.status).toBe(500);
  await expect(response.json()).resolves.toEqual({ error: 'Failed to fetch analytics' });
});
