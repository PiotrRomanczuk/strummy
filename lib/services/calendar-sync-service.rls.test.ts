/**
 * Whose calendars the sync job reads, on the real database. Only the work on one
 * calendar is replaced, because it asks Google. The job sees every integration of the
 * shared database, so only the calls for this suite's accounts are looked at.
 */
import '@/tests/helpers/no-log-persist';

import { fetchAndSyncRecentEvents } from '@/lib/services/google-calendar-sync';
import { actAsAnonymous, describeIfRls, seedTwoTeachers } from '@/lib/testing/rls';
import type { TwoTeacherFixture } from '@/lib/testing/rls';

import { syncAllTeacherCalendars } from './calendar-sync-service';

jest.mock('@/lib/services/google-calendar-sync', () => ({
  fetchAndSyncRecentEvents: jest.fn(async () => ({ success: true, count: 0 })),
}));

describeIfRls('syncAllTeacherCalendars', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    actAsAnonymous(); // points the app's own clients at this stack
    fx = await seedTwoTeachers();
  }, 60_000);

  // The integrations go with the accounts.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('reads the calendar of a connected Google account and of nobody else', async () => {
    const connected = fx.teacherA.userId;
    const otherProvider = fx.teacherB.userId;
    const withoutToken = fx.studentB1.userId;
    const { error } = await fx.service.from('user_integrations').insert([
      { user_id: connected, provider: 'google', access_token: 'test-token' },
      { user_id: otherProvider, provider: 'spotify', access_token: 'test-token' },
      { user_id: withoutToken, provider: 'google', access_token: null },
    ]);
    expect(error).toBeNull();

    await syncAllTeacherCalendars();

    const ours = [connected, otherProvider, withoutToken];
    const synced = jest.mocked(fetchAndSyncRecentEvents).mock.calls.map(([userId]) => userId);
    expect(synced.filter((userId) => ours.includes(userId))).toEqual([connected]);
  });
});
