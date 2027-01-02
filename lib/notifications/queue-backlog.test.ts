/**
 * @jest-environment node
 */
import {
  QUEUE_BACKLOG_ALARM_MINUTES,
  backlogCutoff,
  readQueueBacklog,
  summarizeBacklog,
} from './queue-backlog';

import type { createAdminClient } from '@/lib/supabase/admin';

const NOW = new Date('2026-11-27T12:00:00.000Z');

describe('summarizeBacklog', () => {
  it('is not stale when nothing is overdue', () => {
    expect(summarizeBacklog(0, null, NOW)).toEqual({
      overdue: 0,
      oldestDueAt: null,
      oldestAgeMinutes: null,
      isStale: false,
    });
  });

  it('measures the oldest row in whole minutes past its due time', () => {
    const due = '2026-11-27T10:29:30.000Z'; // 90.5 min before NOW
    expect(summarizeBacklog(3, due, NOW)).toEqual({
      overdue: 3,
      oldestDueAt: due,
      oldestAgeMinutes: 90,
      isStale: true,
    });
  });

  it('stays stale with an unparsable timestamp rather than hiding the backlog', () => {
    expect(summarizeBacklog(1, 'not-a-date', NOW)).toMatchObject({
      isStale: true,
      oldestAgeMinutes: null,
    });
  });
});

describe('backlogCutoff', () => {
  it('is the alarm threshold before now', () => {
    expect(QUEUE_BACKLOG_ALARM_MINUTES).toBe(60);
    expect(backlogCutoff(NOW)).toBe('2026-11-27T11:00:00.000Z');
  });
});

// Which rows count is tested on the real queue in `queue-backlog.rls.test.ts`.
describe('readQueueBacklog', () => {
  it('throws on a query error so the run is reported as failed', async () => {
    const query = {
      select: () => query,
      eq: () => query,
      lte: () => query,
      order: () => query,
      limit: async () => ({ data: null, count: null, error: { message: 'boom' } }),
    };
    const client = { from: () => query } as unknown as ReturnType<typeof createAdminClient>;

    await expect(readQueueBacklog(NOW, client)).rejects.toThrow('queue backlog query failed: boom');
  });
});
