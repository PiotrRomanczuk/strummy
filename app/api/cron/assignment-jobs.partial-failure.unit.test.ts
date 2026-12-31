/**
 * @jest-environment node
 *
 * The daily notification jobs go through every row and then answer
 * `success: false` when some of them could not be queued.
 */

import { GET as dueReminders } from './assignment-due-reminders/route';
import { GET as overdueCheck } from './assignment-overdue-check/route';
import { GET as weeklyDigest } from './weekly-digest/route';
import { queueNotification } from '@/lib/services/notification-service';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/auth/cron-auth', () => ({ verifyCronSecret: () => null }));
jest.mock('@/lib/notifications/notification-logger', () => ({
  logCronStart: jest.fn(),
  logCronComplete: jest.fn(),
  logCronError: jest.fn(),
  logError: jest.fn(),
}));
jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));
jest.mock('@/lib/services/notification-service', () => ({ queueNotification: jest.fn() }));
jest.mock('@/lib/access/ended-collaboration', () => ({
  withoutEndedPairs: jest.fn(async (_client: unknown, rows: unknown[]) => rows),
}));

let mockTables: Record<string, { data: unknown[] | null; error: { message: string } | null }>;

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const query: Record<string, unknown> = {
        then: (resolve: (value: unknown) => unknown) =>
          resolve(mockTables[table] ?? { data: [], error: null }),
      };
      for (const method of ['select', 'eq', 'is', 'in', 'gte', 'lte', 'lt', 'order']) {
        query[method] = () => query;
      }
      return query;
    },
  }),
}));

const assignment = (id: string) => ({
  id,
  title: 'Scales',
  due_date: '2026-12-30',
  student_id: `student-of-${id}`,
  student_profile: null,
});

const queue = jest.mocked(queueNotification);
const request = () => new Request('http://localhost/api/cron');

beforeEach(() => {
  queue.mockReset();
  mockTables = {
    assignments: { data: [assignment('a1'), assignment('a2')], error: null },
    notification_preferences: {
      data: [{ profile_id: 's1' }, { profile_id: 's2' }],
      error: null,
    },
  };
});

describe.each([
  ['assignment due reminders', dueReminders, 'reminders were not queued'],
  ['assignment overdue check', overdueCheck, 'overdue alerts were not queued'],
  ['weekly digest', weeklyDigest, 'digests were not queued'],
])('%s', (_name, run, what) => {
  it('queues the rest and reports the one it could not', async () => {
    queue
      .mockResolvedValueOnce({ success: false, error: 'refused' })
      .mockResolvedValueOnce({ success: true });

    const body = await (await run(request())).json();

    expect(queue).toHaveBeenCalledTimes(2);
    expect(body).toMatchObject({
      success: false,
      error: `1 of 2 ${what}`,
      queued: 1,
      failed: 1,
    });
  });

  it('is a success when everything was queued', async () => {
    queue.mockResolvedValue({ success: true });

    await expect((await run(request())).json()).resolves.toMatchObject({
      success: true,
      failed: 0,
    });
  });
});

it('does not send a digest built from lessons it could not read', async () => {
  mockTables.lessons = { data: null, error: { message: 'statement timeout' } };

  const body = await (await weeklyDigest(request())).json();

  expect(queue).not.toHaveBeenCalled();
  expect(body).toMatchObject({ success: false, failed: 2 });
});

it.each([
  ['due reminders', dueReminders],
  ['overdue check', overdueCheck],
])('%s: a relative link when no app URL is set', async (_name, run) => {
  const saved = { ...process.env };
  delete process.env.NEXT_PUBLIC_APP_URL;
  delete process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE;
  queue.mockResolvedValue({ success: true });

  await run(request());

  expect(queue.mock.calls[0][0].templateData.assignmentLink).toBe('/dashboard/assignments/a1');
  process.env = saved;
});
