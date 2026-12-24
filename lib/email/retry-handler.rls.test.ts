/**
 * Retries of failed mails on the real database: which rows are due, what an
 * attempt leaves behind, and the whole life of a mail that keeps failing. Only
 * SMTP is faked. The retry reads every failed mail in the database, so it is
 * given this suite's rows alone.
 */
import '@/tests/helpers/no-log-persist';

import { retryFailedNotifications } from '@/lib/services/notification-queue-processor';
import {
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
} from '@/lib/testing/rls';
import {
  BACKOFF_SCHEDULE_MINUTES,
  getDeadLetterCandidates,
  getRetryableNotifications,
} from './retry-handler';

const mockSmtp = { attempts: 0, isDown: true };
const mockOurs = new Set<string>();

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: {
    sendMail: async () => {
      mockSmtp.attempts += 1;
      if (mockSmtp.isDown) throw new Error('421 try again later');
    },
  },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));

jest.mock('./retry-handler', () => {
  const real = jest.requireActual('./retry-handler');
  type Row = { recipient_profile_id: string };
  return {
    ...real,
    getRetryableNotifications: async (limit = 1000) =>
      (await real.getRetryableNotifications(limit)).filter((row: Row) =>
        mockOurs.has(row.recipient_profile_id)
      ),
  };
});

const MINUTE = 60_000;
const LONG_AGO = '2001-01-01T00:00:00Z';

describeIfRls('retry of failed mails', () => {
  const db = createServiceClient();
  let student: { id: string; userId: string; email: string };

  /** A failed mail whose last attempt was `minutesAgo`. Old `created_at`: first in every batch. */
  const failedMail = (retry_count: number, minutesAgo: number, values = {}) =>
    seedRow(db, 'notification_log', {
      notification_type: 'milestone_reached',
      recipient_profile_id: student.id,
      recipient_email: student.email,
      subject: 'Milestone',
      template_data: { milestone: '10 lessons' },
      status: 'failed',
      retry_count,
      created_at: LONG_AGO,
      updated_at: new Date(Date.now() - minutesAgo * MINUTE).toISOString(),
      ...values,
    });

  const read = async (id: string) => {
    const columns = 'status, retry_count, sent_at, error_message';
    const { data, error } = await db.from('notification_log').select(columns).eq('id', id).single();
    if (error) throw new Error(error.message);
    return data;
  };

  /** Runs the retry as if `minutes` had passed. */
  async function retryAfter(minutes: number) {
    const now = new Date(Date.now() + minutes * MINUTE);
    const real = 'hrtime nextTick performance queueMicrotask setImmediate clearImmediate';
    const timers = 'setInterval clearInterval setTimeout clearTimeout';
    const doNotFake = `${real} ${timers}`.split(' ') as 'setTimeout'[];
    jest.useFakeTimers({ now, doNotFake });
    try {
      return await retryFailedNotifications();
    } finally {
      jest.useRealTimers();
    }
  }

  beforeAll(async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    actAsAnonymous(); // points the app's own clients at this stack
    student = await createRlsUser(db, 'student', 'retry', { is_development: false });
    mockOurs.add(student.id);
  }, 60_000);

  beforeEach(async () => {
    Object.assign(mockSmtp, { attempts: 0, isDown: true });
    const { error } = await db
      .from('notification_log')
      .delete()
      .eq('recipient_profile_id', student.id);
    if (error) throw new Error(error.message);
  });

  afterAll(async () => {
    delete process.env.STUDENT_EMAILS_ENABLED;
    const { error } = await db.auth.admin.deleteUser(student.userId);
    if (error) throw new Error(error.message);
  });

  it('each attempt waits its own time: 1, 5, 30, 120 and 1440 minutes', async () => {
    const due: string[] = [];
    for (const [attempts, minutes] of BACKOFF_SCHEDULE_MINUTES.entries()) {
      due.push(await failedMail(attempts, minutes + 0.5));
      await failedMail(attempts, minutes - 0.5);
    }
    await failedMail(5, 10_000); // given up
    await failedMail(0, 10_000, { status: 'sent' });
    await failedMail(0, 10_000, { status: 'skipped' });

    const ready = await getRetryableNotifications();
    expect(ready.map((row) => row.id).sort()).toEqual(due.sort());
  });

  it('older mails that still wait do not hide one that is due', async () => {
    for (let i = 0; i < 3; i++) await failedMail(4, 10);
    const due = await failedMail(0, 10, { created_at: '2001-01-02T00:00:00Z' });
    const ready = await getRetryableNotifications(3);
    expect(ready.map((row) => row.id)).toEqual([due]);
  });

  it('a mail that gets through on the third attempt is sent once', async () => {
    const id = await failedMail(0, 0);
    for (const [index, minutes] of [2, 6, 31].entries()) {
      mockSmtp.isDown = index < 2;
      await retryAfter(minutes);
    }
    expect(await read(id)).toMatchObject({ status: 'sent', retry_count: 3, error_message: null });
    expect((await read(id)).sent_at).not.toBeNull();
    await retryAfter(3000);
    expect(mockSmtp.attempts).toBe(3);
  });

  it('a mail that never gets through is given up after five attempts, with the last error', async () => {
    const id = await failedMail(0, 0);
    for (const [done, minutes] of BACKOFF_SCHEDULE_MINUTES.entries()) {
      await retryAfter(minutes - 0.5);
      expect(mockSmtp.attempts).toBe(done); // too early
      await retryAfter(minutes + 0.5);
      expect(mockSmtp.attempts).toBe(done + 1);
      if (done < 4) {
        expect(await read(id)).toEqual({
          status: 'failed',
          retry_count: done + 1,
          sent_at: null,
          error_message: '421 try again later',
        });
      }
    }
    expect((await read(id)).status).toBe('bounced');
    mockSmtp.isDown = false;
    await retryAfter(3000);
    expect(mockSmtp.attempts).toBe(5);
  });

  it('only mails with five attempts behind them are given up', async () => {
    const five = await failedMail(5, 1);
    await failedMail(4, 1);
    const candidates = await getDeadLetterCandidates(1000);
    const ours = candidates.filter((row) => row.recipient_profile_id === student.id);
    expect(ours.map((row) => row.id)).toEqual([five]);
  });
});
