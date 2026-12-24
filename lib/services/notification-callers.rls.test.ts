/**
 * Mails and in-app rows that do not go through `sendNotification`, on the real
 * database: admin mail, the retry of a failed mail, and a caller that writes the
 * in-app row itself (`acceptsNotification`). All of them ask the same questions
 * as the send function: is the account open, does the person still want this?
 *
 * Only SMTP is faked. The retry reads every failed mail in the database, so it
 * is given this suite's rows alone.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  updateRow,
} from '@/lib/testing/rls';
import { sendDailyAdminSummary } from './notification-monitoring';
import { retryFailedNotifications } from './notification-queue-processor';
import { acceptsNotification } from './notification-service';

const mockMails: { to: string }[] = [];
const mockOurs = new Set<string>();

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async (mail: { to: string }) => void mockMails.push(mail) },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));

jest.mock('@/lib/email/retry-handler', () => {
  const real = jest.requireActual('@/lib/email/retry-handler');
  type Row = { recipient_profile_id: string };
  return {
    ...real,
    getRetryableNotifications: async () =>
      (await real.getRetryableNotifications(1000)).filter((row: Row) =>
        mockOurs.has(row.recipient_profile_id)
      ),
    processDeadLetterQueue: async () => 0,
  };
});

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
    mockOurs.add(user.id);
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
    process.env.STUDENT_EMAILS_ENABLED = 'true';
  });

  beforeEach(() => {
    mockMails.length = 0;
  });

  afterAll(async () => {
    delete process.env.STUDENT_EMAILS_ENABLED;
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

  it('a failed mail is not retried once the person has switched its type off', async () => {
    const student = await account('student', 'retry');
    const failed = (notification_type: string) =>
      seedRow(db, 'notification_log', {
        notification_type,
        recipient_profile_id: student.id,
        recipient_email: student.email,
        subject: 'Failed before',
        template_data: { songTitle: 'Wish You Were Here', milestone: '10 lessons' },
        status: 'failed',
        updated_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      });
    const unwanted = await failed(TYPE);
    const wanted = await failed('milestone_reached');
    await setEnabled(student.id, false);

    await retryFailedNotifications();

    expect(mockMails).toHaveLength(1);
    const { data } = await db
      .from('notification_log')
      .select('id, status, error_message')
      .in('id', [unwanted, wanted]);
    expect(new Map(data!.map((row) => [row.id, `${row.status}: ${row.error_message}`]))).toEqual(
      new Map([
        [unwanted, 'skipped: User preference disabled'],
        [wanted, 'sent: null'],
      ])
    );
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
