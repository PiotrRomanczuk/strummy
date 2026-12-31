/**
 * @jest-environment node
 *
 * A failed read of the integrations is an error; no integrations is not.
 */

import { syncAllTeacherCalendars } from './calendar-sync-service';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn(), info: jest.fn() } }));
jest.mock('@/lib/services/google-calendar-sync', () => ({ fetchAndSyncRecentEvents: jest.fn() }));

const reading = (result: { data: unknown[] | null; error: { message: string } | null }) =>
  ({ from: () => ({ select: () => ({ eq: () => ({ not: async () => result }) }) }) }) as never;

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
