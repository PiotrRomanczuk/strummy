/**
 * @jest-environment node
 *
 * A failed read of the integrations is an error; no integrations is not.
 */

import { syncAllTeacherCalendars } from './calendar-sync-service';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn(), info: jest.fn() } }));
jest.mock('@/lib/services/google-calendar-sync', () => ({ fetchAndSyncRecentEvents: jest.fn() }));

let mockRead: { data: unknown[] | null; error: { message: string } | null };

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ not: async () => mockRead }) }) }),
  }),
}));

it('rejects when the integrations cannot be read', async () => {
  mockRead = { data: null, error: { message: 'statement timeout' } };

  await expect(syncAllTeacherCalendars()).rejects.toThrow('Failed to read calendar integrations');
});

it('has nothing to do without integrations', async () => {
  mockRead = { data: [], error: null };

  await expect(syncAllTeacherCalendars()).resolves.toMatchObject({ teachersSynced: 0, errors: [] });
});
