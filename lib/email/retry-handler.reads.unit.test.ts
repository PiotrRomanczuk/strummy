/**
 * @jest-environment node
 *
 * A notification log that cannot be read is an error, not an empty list: the
 * caller's run has to end as failed.
 */

import {
  getDeadLetterCandidates,
  getRetryableNotifications,
  processDeadLetterQueue,
} from './retry-handler';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/notifications/notification-logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logNotificationRetry: jest.fn(),
  logDeadLetter: jest.fn(),
}));

let mockResult: { data: unknown[] | null; error: { message: string } | null };

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    const query: Record<string, unknown> = { limit: async () => mockResult };
    for (const method of ['select', 'eq', 'or', 'gte', 'order']) query[method] = () => query;
    return { from: () => query };
  },
}));

beforeEach(() => {
  mockResult = { data: null, error: { message: 'statement timeout' } };
});

it.each([
  ['getRetryableNotifications', getRetryableNotifications],
  ['getDeadLetterCandidates', getDeadLetterCandidates],
  ['processDeadLetterQueue', processDeadLetterQueue],
])('%s rejects when the read fails', async (_name, read) => {
  await expect(read()).rejects.toThrow('Failed to fetch');
});

it('answers an empty list for an empty log', async () => {
  mockResult = { data: [], error: null };

  await expect(getRetryableNotifications()).resolves.toEqual([]);
  await expect(processDeadLetterQueue()).resolves.toBe(0);
});
