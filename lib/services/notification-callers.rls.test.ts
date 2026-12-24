/**
 * Notifications that do not go through `sendNotification`, on the real database:
 * admin mail, and a caller that writes the in-app row itself
 * (`acceptsNotification`). They ask what the send function asks: is the account
 * open, does the person still want this? Only SMTP is faked.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  updateRow,
} from '@/lib/testing/rls';
import { sendDailyAdminSummary } from './notification-monitoring';
import { acceptsNotification } from './notification-service';

const mockMails: { to: string }[] = [];

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async (mail: { to: string }) => void mockMails.push(mail) },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));

const TYPE = 'song_mastery_achievement';

describeIfRls('notifications outside the send function', () => {
  const db = createServiceClient();
  const tag = `callers-${Date.now().toString(36)}`;
  const users: string[] = [];

  async function account(role: 'admin' | 'student', label: string, profile = {}) {
    const user = await createRlsUser(db, role, `${label}-${tag}`, {
      is_development: false,
      ...profile,
    });
    users.push(user.userId);
    return user;
  }

  async function setEnabled(id: string, enabled: boolean) {
    const { data, error } = await db
      .from('notification_preferences')
      .update({ enabled })
      .match({ profile_id: id, notification_type: TYPE })
      .select('id');
    if (error || data.length !== 1) throw new Error(`preference: ${error?.message}`);
  }

  beforeAll(() => {
    actAsAnonymous(); // points the app's own clients at this stack
  });

  beforeEach(() => {
    mockMails.length = 0;
  });

  afterAll(async () => {
    const failures: string[] = [];
    for (const userId of users) {
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error) failures.push(`${userId}: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('admin mail skips demo, deactivated and deleted admins', async () => {
    const working = await account('admin', 'open');
    const others = [
      await account('admin', 'demo', { is_development: true }),
      await account('admin', 'off', { is_active: false }),
      await account('admin', 'gone', { deleted_at: new Date().toISOString() }),
    ];

    await sendDailyAdminSummary();

    const addresses = mockMails.flatMap((mail) => mail.to.split(','));
    expect(addresses).toContain(working.email);
    for (const { email } of others) expect(addresses).not.toContain(email);
  });

  it('acceptsNotification: an open account that has the type on, nobody else', async () => {
    const student = await account('student', 'accepts');
    const states: [string, Record<string, unknown>, boolean][] = [
      ['open', {}, true],
      ['demo', { is_development: true }, true],
      ['deactivated', { is_active: false }, false],
      ['deleted', { deleted_at: new Date().toISOString() }, false],
    ];
    for (const [state, values, expected] of states) {
      const open = { is_active: true, deleted_at: null, is_development: false };
      await updateRow(db, 'profiles', student.id, { ...open, ...values });
      expect([state, await acceptsNotification(student.id, TYPE)]).toEqual([state, expected]);
    }

    await updateRow(db, 'profiles', student.id, { is_active: true, deleted_at: null });
    await setEnabled(student.id, false);
    expect(await acceptsNotification(student.id, TYPE)).toBe(false);
    expect(await acceptsNotification(randomUUID(), TYPE)).toBe(false);
  });
});
