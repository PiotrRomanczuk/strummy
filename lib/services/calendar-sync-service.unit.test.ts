/**
 * @jest-environment node
 *
 * A failed read of the integrations is an error; no integrations is not. One
 * teacher's failure is reported and does not stop the others. Whose calendars
 * are read is proved on the real database: `calendar-sync-service.rls.test.ts`.
 */

import { fetchAndSyncRecentEvents } from '@/lib/services/google-calendar-sync';

import { syncAllTeacherCalendars } from './calendar-sync-service';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn(), info: jest.fn() } }));
jest.mock('@/lib/services/google-calendar-sync', () => ({ fetchAndSyncRecentEvents: jest.fn() }));

/** A client that answers its one read with `result`, whatever it is asked. */
function reading(result: { data: unknown[] | null; error: { message: string } | null }) {
  const query: unknown = new Proxy(Promise.resolve(result), {
    get: (answer, name) => (name === 'then' ? answer.then.bind(answer) : () => query),
  });
  return query as never;
}

it('rejects when the integrations cannot be read', async () => {
  const client = reading({ data: null, error: { message: 'statement timeout' } });

  await expect(syncAllTeacherCalendars(client)).rejects.toThrow(
    'Failed to read calendar integrations'
  );
});

it('has nothing to do without integrations', async () => {
  const client = reading({ data: [], error: null });

  await expect(syncAllTeacherCalendars(client)).resolves.toMatchObject({
    teachersSynced: 0,
    errors: [],
  });
});

it('counts every teacher and goes on after one that failed', async () => {
  const client = reading({
    data: [{ user_id: 'broken' }, { user_id: 'silent' }, { user_id: 'fine' }],
    error: null,
  });
  (fetchAndSyncRecentEvents as jest.Mock)
    .mockResolvedValueOnce({ success: false, error: 'token revoked' })
    .mockResolvedValueOnce({ success: false })
    .mockResolvedValueOnce({ success: true, count: 2, skipped: 1 });

  await expect(syncAllTeacherCalendars(client)).resolves.toEqual({
    teachersSynced: 1,
    lessonsImported: 2,
    lessonsSkipped: 1,
    errors: [
      { teacherId: 'broken', error: 'token revoked' },
      { teacherId: 'silent', error: 'Unknown error' },
    ],
  });
});
