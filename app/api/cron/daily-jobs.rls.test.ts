/**
 * The daily jobs over time, on the real database: what a student receives, and on
 * which day, when every morning run is repeated in the afternoon. Only SMTP is faked.
 *
 * The clock is pinned to 2034, so on a shared stack the jobs select only what is
 * seeded here. The digest selects everybody: what is queued for others is dropped.
 */
import '@/tests/helpers/no-log-persist';

import { processQueuedNotifications } from '@/lib/services/notification-queue-processor';
import {
  actAsAnonymous,
  createServiceClient,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { GET as homeworkDue } from './assignment-due-reminders/route';
import { GET as homeworkOverdue } from './assignment-overdue-check/route';
import { GET as lessonReminders } from './lesson-reminders/route';
import { GET as weeklyDigest } from './weekly-digest/route';

const mockOurs = new Set<string>();
const mockMails: { to: string }[] = [];

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async (mail: { to: string }) => void mockMails.push(mail) },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));

jest.mock('@/lib/notifications/queue-notification', () => {
  const real = jest.requireActual('@/lib/notifications/queue-notification');
  return {
    ...real,
    // First in the queue and due at once, whatever day the job was pinned to.
    queueNotification: async (params: { recipientUserId: string }) =>
      mockOurs.has(params.recipientUserId)
        ? real.queueNotification({ ...params, priority: 10_000, scheduledFor: new Date(0) })
        : { success: true, skipped: true },
  };
});

/** Only the date is fake: the requests to the database need real timers. */
const REAL_TIMERS =
  'hrtime nextTick performance queueMicrotask setImmediate clearImmediate setInterval clearInterval setTimeout clearTimeout'.split(
    ' '
  ) as 'setTimeout'[];

describeIfRls('daily jobs', () => {
  const db = createServiceClient();
  let fx: TwoTeacherFixture;

  /** Runs the jobs of that day at a pinned moment, as the dispatcher does. */
  async function runJobs(moment: string) {
    jest.useFakeTimers({ now: new Date(moment), doNotFake: REAL_TIMERS });
    try {
      const daily = [lessonReminders, homeworkDue, homeworkOverdue];
      const isSunday = new Date().getUTCDay() === 0;
      for (const job of isSunday ? [...daily, weeklyDigest] : daily) {
        const headers = { authorization: 'Bearer daily-suite' };
        const response = await job(new Request('http://localhost/api/cron', { headers }));
        expect(await response.json()).toMatchObject({ success: true });
      }
    } finally {
      jest.useRealTimers();
    }
  }

  /** Types of the delivered notifications, oldest first. */
  async function delivered() {
    const { data, error } = await db
      .from('notification_queue')
      .select('notification_type')
      .match({ recipient_profile_id: fx.studentA1.id, status: 'sent' })
      .order('processed_at');
    if (error) throw new Error(error.message);
    return data.map((row) => row.notification_type as string);
  }

  beforeAll(() => {
    process.env.CRON_SECRET = 'daily-suite';
    actAsAnonymous(); // points the app's own clients at this stack
  });

  afterEach(async () => {
    delete process.env.STUDENT_EMAILS_ENABLED;
    await fx?.cleanup();
  });

  it.each([
    ['on', 'true'],
    ['off', 'false'],
  ])(
    'a fortnight with student mail %s: everything is told once, on its day',
    async (_state, isMailOn) => {
      process.env.STUDENT_EMAILS_ENABLED = isMailOn;
      mockMails.length = 0;
      fx = await seedTwoTeachers();
      const student = fx.studentA1.id;
      mockOurs.add(student);
      await updateRow(db, 'profiles', student, { is_development: false });
      const { error } = await db
        .from('notification_preferences')
        .update({ enabled: true })
        .match({ profile_id: student, notification_type: 'weekly_progress_digest' });
      expect(error).toBeNull();
      const pair = { teacher_id: fx.teacherA.id, student_id: student, title: 'Weekly' };
      await seedRow(db, 'assignments', { ...pair, due_date: '2034-06-16' });
      for (const day of ['2034-06-14', '2034-06-21']) {
        await seedRow(db, 'lessons', { ...pair, scheduled_at: `${day}T15:00:00Z` });
      }

      const timeline: string[] = [];
      for (let day = 12; day <= 25; day++) {
        for (const time of ['06:25', '14:00']) {
          await runJobs(`2034-06-${day}T${time}:00Z`);
          await processQueuedNotifications(10);
          for (const type of (await delivered()).slice(timeline.length)) {
            timeline.push(`${day} June ${time} ${type}`);
          }
        }
      }

      expect(timeline).toEqual([
        '13 June 06:25 lesson_reminder_24h',
        '14 June 06:25 assignment_due_reminder', // due on the 16th: exactly two days ahead
        '17 June 06:25 assignment_overdue_alert', // the day after
        '18 June 06:25 weekly_progress_digest', // Sunday
        '20 June 06:25 lesson_reminder_24h',
        '25 June 06:25 weekly_progress_digest',
      ]);
      const inApp = await db.from('in_app_notifications').select('id').eq('profile_id', student);
      // Others' mail waiting in a shared queue goes out here too: only ours counts.
      const mails = mockMails.filter((mail) => mail.to === fx.studentA1.email);
      expect([mails.length, inApp.data?.length]).toEqual(isMailOn === 'true' ? [6, 0] : [0, 6]);
    },
    120_000
  );
});
