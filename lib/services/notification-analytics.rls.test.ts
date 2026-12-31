/**
 * The paged read against the real database: the query's order and range are
 * accepted and a seeded row is counted.
 */
import '@/tests/helpers/no-log-persist';

import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';
import { readNotificationAnalytics } from './notification-analytics';

describeIfRls('notification analytics on the real database', () => {
  let fx: TwoTeacherFixture;
  let logId: string | undefined;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (logId) await fx.service.from('notification_log').delete().eq('id', logId);
    await fx?.cleanup();
  });

  it('counts a row dated after the start', async () => {
    logId = await seedRow(fx.service, 'notification_log', {
      notification_type: 'lesson_recap',
      recipient_profile_id: fx.studentA1.id,
      recipient_email: fx.studentA1.email,
      status: 'sent',
      subject: 'analytics suite',
      created_at: '2033-01-02T10:00:00.000Z',
    });

    const since = new Date('2033-01-01T00:00:00.000Z');
    const figures = await readNotificationAnalytics(since, fx.service as never);

    expect(figures.sentByDay).toContainEqual({ date: '2033-01-02', count: 1 });
  });
});
