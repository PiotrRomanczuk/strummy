/**
 * The hourly mail limit of one recipient on the real database: which rows of
 * notification_log count towards it.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createRlsUser, createServiceClient, describeIfRls } from '@/lib/testing/rls';
import { checkRateLimit } from './rate-limiter';

const HOUR_LIMIT = 100;
const MINUTE = 60_000;

describeIfRls('the hourly mail limit of one recipient', () => {
  const db = createServiceClient();
  const accounts: string[] = [];
  const recipients: string[] = [];
  let full: string;
  let almostFull: string;

  /** Rows of mails to one person with this status, written `minutesAgo`. */
  const mails = (count: number, recipient: string, status: string, minutesAgo = 1) =>
    Array.from({ length: count }, () => ({
      notification_type: 'milestone_reached',
      recipient_profile_id: recipient,
      recipient_email: 'limit@example.test',
      subject: 'Milestone',
      status,
      created_at: new Date(Date.now() - minutesAgo * MINUTE).toISOString(),
    }));

  beforeAll(async () => {
    for (const tag of ['mail-limit-full', 'mail-limit-almost']) {
      const person = await createRlsUser(db, 'student', tag);
      accounts.push(person.userId);
      recipients.push(person.id);
    }
    [full, almostFull] = recipients;

    const { error } = await db.from('notification_log').insert([
      ...mails(HOUR_LIMIT - 2, full, 'sent'),
      ...mails(1, full, 'sent', 50),
      ...mails(1, full, 'pending'),
      ...mails(HOUR_LIMIT - 1, almostFull, 'sent'),
      // Neither of these counts, or this person would be at the limit too.
      ...mails(1, almostFull, 'failed'),
      ...mails(1, almostFull, 'sent', 70),
    ]);
    if (error) throw new Error(error.message);
  });

  afterAll(async () => {
    const { error } = await db
      .from('notification_log')
      .delete()
      .in('recipient_profile_id', recipients);
    const failed = error ? [error.message] : [];
    for (const userId of accounts) {
      const deleted = await db.auth.admin.deleteUser(userId);
      if (deleted.error) failed.push(deleted.error.message);
    }
    if (failed.length > 0) throw new Error(failed.join('; '));
  });

  it('refuses the next mail once 100 sent or waiting mails went out within the hour', async () => {
    await expect(checkRateLimit(full)).resolves.toEqual({ allowed: false, retryAfter: 3600 });
  });

  it('still allows a mail at 99: failed, hour-old and other people’s mails do not count', async () => {
    await expect(checkRateLimit(almostFull)).resolves.toEqual({ allowed: true });
  });
});
