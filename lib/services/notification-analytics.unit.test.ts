/**
 * @jest-environment node
 *
 * The client is passed in, standing for PostgREST with `max_rows = 1000`.
 */

import { readNotificationAnalytics } from './notification-analytics';

jest.mock('server-only', () => ({}));

const statusAt = (index: number) => {
  if (index < 1200) return 'sent';
  if (index < 1350) return 'failed';
  return index < 1440 ? 'bounced' : 'skipped';
};
const rows = Array.from({ length: 1500 }, (_, index) => ({
  status: statusAt(index),
  notification_type: 'lesson_recap',
  created_at: index < 1000 ? '2026-12-01T10:00:00Z' : '2026-12-02T10:00:00Z',
}));

function client(error: { message: string } | null = null) {
  const query: Record<string, unknown> = {
    range: async (from: number, to: number) => ({
      data: error ? null : rows.slice(from, Math.min(to + 1, from + 1000)),
      error,
    }),
  };
  for (const method of ['select', 'gte', 'order']) query[method] = () => query;
  return { from: () => query } as never;
}

it('counts every row, past the size of one page, and the share of each status', async () => {
  await expect(readNotificationAnalytics(new Date(0), client())).resolves.toMatchObject({
    totalSent: 1500,
    successRate: 80,
    failureRate: 10,
    bounceRate: 6,
    optOutRate: 4,
    sentByType: { lesson_recap: 1500 },
    sentByDay: [
      { date: '2026-12-01', count: 1000 },
      { date: '2026-12-02', count: 500 },
    ],
  });
});

it('rejects when a page cannot be read', async () => {
  await expect(
    readNotificationAnalytics(new Date(0), client({ message: 'statement timeout' }))
  ).rejects.toThrow('notification_log could not be read');
});
