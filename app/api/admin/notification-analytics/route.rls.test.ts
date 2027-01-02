/**
 * GET /api/admin/notification-analytics with real sessions on the real
 * database: the figures cover every account, so only an admin reads them.
 *
 * @see app/api/admin/notification-analytics/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import type { NotificationAnalytics } from '@/types/notifications';
import { GET } from './route';

const DAY_MS = 86_400_000;

describeIfRls('/api/admin/notification-analytics — admin only', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let logId: string | undefined;
  let sentBefore: number;
  const sentAt = new Date(Date.now() - 40 * DAY_MS).toISOString();

  const figures = async (days: number) =>
    readResponse<NotificationAnalytics>(
      await GET(apiRequest(`/api/admin/notification-analytics?days=${days}`))
    );
  /** Messages of the seeded day: the shared database holds others of that day. */
  const sentThatDay = ({ json }: Awaited<ReturnType<typeof figures>>) =>
    json.sentByDay.find((day) => day.date === sentAt.slice(0, 10))?.count ?? 0;
  const actAsAdmin = async () => {
    if (!admin) throw new Error('no admin');
    await actAs(admin);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `notif-stats-${Date.now().toString(36)}`);
    await actAsAdmin();
    sentBefore = sentThatDay(await figures(90));
    logId = await seedRow(fx.service, 'notification_log', {
      notification_type: 'lesson_recap',
      recipient_profile_id: fx.studentA1.id,
      recipient_email: fx.studentA1.email,
      status: 'sent',
      subject: 'analytics route suite',
      created_at: sentAt,
    });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (logId) await fx.service.from('notification_log').delete().eq('id', logId);
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it('refuses a visitor', async () => {
    actAsAnonymous();
    expect((await figures(30)).status).toBe(401);
  });

  it.each(['teacherA', 'studentA1'] as const)('refuses %s', async (who) => {
    await actAs(fx[who]);
    const { status, json } = await figures(30);
    expect(status).toBe(403);
    expect(json).not.toHaveProperty('totalSent');
  });

  it('gives the admin the days asked for: a message of 40 days ago is in 90, not in 30', async () => {
    await actAsAdmin();
    const [quarter, month] = [await figures(90), await figures(30)];
    expect([quarter.status, month.status]).toEqual([200, 200]);

    expect(sentThatDay(quarter)).toBe(sentBefore + 1);
    expect(sentThatDay(month)).toBe(0);
  });

  it('answers 400 to the admin for any other number of days', async () => {
    await actAsAdmin();
    expect((await figures(14)).status).toBe(400);
  });
});
