/**
 * The alerts and the daily summary for admins, counted from real rows of the mail log
 * and the queue. Only SMTP is faked. The checks look at everybody's rows, and the
 * database is shared: every read is narrowed to the rows of the suite's own account.
 *
 * Which admins may get mail at all is in notification-callers.rls.test.ts.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
} from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { withOnlyRows, withOnlyWhere } from '@/lib/testing/rls/only-rows';

import {
  checkBounceRate,
  checkFailureRate,
  checkQueueBacklog,
  sendDailyAdminSummary,
} from './notification-monitoring';

type Mail = { from: string; replyTo: string; to: string; subject: string; html: string };
const mockMails: Mail[] = [];
let mockSmtpError: Error | null = null;
jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: {
    sendMail: async (mail: Mail) => {
      if (mockSmtpError) throw mockSmtpError;
      mockMails.push(mail);
    },
  },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const times = <T>(count: number, row: T): T[] => Array.from({ length: count }, () => row);

describeIfRls('notification monitoring', () => {
  const db = createServiceClient();
  const tag = `monitoring-${Date.now().toString(36)}`;
  const users: Awaited<ReturnType<typeof createRlsUser>>[] = [];
  let admins: typeof users;
  /** Whose mail is counted; not an admin. */
  let reader: (typeof users)[number];

  const insert = async (
    table: 'notification_log' | 'notification_queue',
    rows: Record<string, unknown>[]
  ) => {
    // Rows sent together need the same columns: what one leaves out would arrive as null.
    const base = { recipient_profile_id: reader.id, template_data: {}, created_at: ago(0) };
    const log = {
      notification_type: 'lesson_recap',
      recipient_email: reader.email,
      subject: 'RLS monitoring',
      // Out of tries, so that no retry job takes it up.
      retry_count: 5,
    };
    // Queued for a far day, so that no drain hands it out.
    const queue = {
      notification_type: 'lesson_recap',
      status: 'pending',
      scheduled_for: '2100-01-01T00:00:00Z',
    };
    const values = { ...base, ...(table === 'notification_log' ? log : queue) };
    const { error } = await db.from(table).insert(rows.map((row) => ({ ...values, ...row })));
    if (error) throw new Error(`${table}: ${error.message}`);
  };
  const log = (rows: Record<string, unknown>[]) => insert('notification_log', rows);
  const queue = (rows: Record<string, unknown>[]) => insert('notification_queue', rows);

  /** The check as it would run if the database held this suite's rows only. */
  const of = (table: string, check: () => Promise<void>) => () =>
    withOnlyWhere(table, 'recipient_profile_id', [reader.id], check);
  const failureRate = of('notification_log', checkFailureRate);
  const backlog = of('notification_queue', checkQueueBacklog);
  const summary = of('notification_log', of('notification_queue', sendDailyAdminSummary));
  // The database adds up everybody's mail of a type, so these are two that no other suite logs.
  const TYPES = ['trial_ending_reminder', 'webhook_expiration_notice'];
  const bounceRate = () =>
    withOnlyWhere('rpc/get_bounce_stats', 'notification_type', TYPES, checkBounceRate);

  /** The one mail that `check` sends to the suite's admins, as text. */
  const mailOf = async (check: () => Promise<void>, to = admins) => {
    await withOnlyRows(
      'profiles',
      to.map((user) => user.id),
      check
    );
    expect(mockMails).toHaveLength(1);
    const { html, ...mail } = mockMails[0];
    const text = html
      .replace(/<(style|head)[\s\S]*?<\/\1>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    return { ...mail, text };
  };

  beforeAll(async () => {
    actAsAnonymous(); // points the app's own clients at this stack
    for (const [role, label] of [
      ['admin', 'one'],
      ['admin', 'two'],
      ['student', 'reader'],
    ] as const) {
      users.push(await createRlsUser(db, role, `${label}-${tag}`, { is_development: false }));
    }
    admins = users.slice(0, 2);
    reader = users[2];
  }, 60_000);

  beforeEach(() => {
    mockMails.length = 0;
    mockSmtpError = null;
  });

  afterEach(async () => {
    for (const table of ['notification_log', 'notification_queue'] as const) {
      const { error } = await db.from(table).delete().eq('recipient_profile_id', reader.id);
      if (error) throw new Error(`${table}: ${error.message}`);
    }
  });

  afterAll(async () => {
    const failures: string[] = [];
    for (const { userId } of users) {
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error) failures.push(`${userId}: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  describe('checkFailureRate: more than 10 % of the last hour', () => {
    it('writes to every admin what failed and how often', async () => {
      await log([
        ...times(16, { status: 'sent' }),
        { status: 'bounced' }, // not a failure: it has an alert of its own
        { status: 'failed', error_message: '550 <zofia@example.com> rejected' },
        { status: 'failed' },
      ]);

      const { to, text, ...mail } = await mailOf(failureRate);

      expect(mail).toEqual({
        from: 'from@example.com',
        replyTo: 'owner@example.com',
        subject: 'Alert: High Notification Failure Rate (10.5%)',
      });
      expect(new Set(to.split(','))).toEqual(new Set(admins.map((admin) => admin.email)));
      expect(text).toContain('Total Sent 19 Failed 2 Failure Rate 10.5%');
      // The mail server's answer as it came, address included, but never as markup.
      expect(text).toContain('550 &lt;zofia@example.com&gt; rejected 1 occurrence ');
    });

    it('lists the five most frequent errors, most frequent first', async () => {
      const errors = ['two', 'five', 'one', 'six', 'three', 'four'];
      const counts: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
      await log(
        errors.flatMap((name) =>
          times(counts[name], { status: 'failed', error_message: `error ${name}` })
        )
      );

      const { text } = await mailOf(failureRate);

      expect(text.match(/error \w+ \d occurrences?/g)).toEqual([
        'error six 6 occurrences',
        'error five 5 occurrences',
        'error four 4 occurrences',
        'error three 3 occurrences',
        'error two 2 occurrences',
      ]);
      expect(text).not.toContain('error one');
    });

    it.each([
      ['exactly 10 %', [...times(9, { status: 'sent' }), { status: 'failed' }]],
      [
        'failures older than an hour',
        [{ status: 'sent' }, ...times(5, { status: 'failed', created_at: ago(61 * MINUTE) })],
      ],
      ['no mail at all', []],
    ])('sends nothing for %s', async (_case, rows) => {
      if (rows.length > 0) await log(rows);

      await failureRate();

      expect(mockMails).toEqual([]);
    });
  });

  describe('checkBounceRate: more than 5 % of one type', () => {
    const [over, atLimit] = TYPES;
    const bounced = (notification_type: string, count: number, sent: number) => [
      ...times(count, { notification_type, status: 'bounced' }),
      ...times(sent - count, { notification_type, status: 'sent' }),
    ];

    it('names the types above the limit only', async () => {
      await log([...bounced(over, 2, 21), ...bounced(atLimit, 1, 20)]);

      const { to, text, ...mail } = await mailOf(bounceRate);

      expect(mail).toEqual({
        from: 'from@example.com',
        replyTo: 'owner@example.com',
        subject: 'Alert: High Email Bounce Rate Detected',
      });
      expect(new Set(to.split(','))).toEqual(new Set(admins.map((admin) => admin.email)));
      expect(text).toContain('TRIAL ENDING REMINDER 2 bounces out of 21 sent (9.5%)');
      expect(text).not.toContain('WEBHOOK EXPIRATION NOTICE');
    });

    it.each([
      ['exactly 5 %', bounced(atLimit, 1, 20)],
      ['no bounce', bounced(atLimit, 0, 3)],
      [
        'a bounce more than a week old',
        [{ notification_type: atLimit, status: 'bounced', created_at: ago(7 * DAY + HOUR) }],
      ],
    ])('sends nothing for %s', async (_case, rows) => {
      await log(rows);

      await bounceRate();

      expect(mockMails).toEqual([]);
    });
  });

  describe('checkQueueBacklog: more than 500 waiting', () => {
    it('writes how many wait and since when; 500 is still fine', async () => {
      await queue([
        ...times(499, { created_at: ago(5 * MINUTE) }),
        { created_at: ago(3 * HOUR) },
        // Handled already: not waiting, however old.
        ...times(3, { status: 'sent', created_at: ago(9 * DAY) }),
      ]);
      await backlog();
      expect(mockMails).toEqual([]);

      await queue([{ created_at: ago(MINUTE) }]);
      const { to, text, ...mail } = await mailOf(backlog);

      expect(mail).toEqual({
        from: 'from@example.com',
        replyTo: 'owner@example.com',
        subject: 'Alert: Large Notification Queue Backlog (501 pending)',
      });
      expect(new Set(to.split(','))).toEqual(new Set(admins.map((admin) => admin.email)));
      expect(text).toContain('Pending 501 Oldest Notification 3 hours ago');
    });
  });

  describe('sendDailyAdminSummary', () => {
    it('sums up the last 24 hours: how many, how many arrived, the five largest types', async () => {
      const counts = {
        lesson_recap: 2,
        lesson_reminder_24h: 6,
        student_welcome: 1,
        assignment_created: 4,
        lesson_cancelled: 3,
        song_mastery_achievement: 5,
      };
      await log([
        ...Object.entries(counts).flatMap(([notification_type, count]) =>
          times(count, { notification_type, status: 'sent' })
        ),
        ...times(2, { notification_type: 'lesson_reminder_24h', status: 'failed' }),
        { notification_type: 'lesson_reminder_24h', status: 'bounced' }, // did not arrive either
        { status: 'failed', created_at: ago(25 * HOUR) },
      ]);
      await queue([
        { created_at: ago(MINUTE) },
        { created_at: ago(2 * HOUR) },
        { status: 'sent', created_at: ago(9 * DAY) },
      ]);

      const { to, text, ...mail } = await mailOf(summary);

      expect(mail).toEqual({
        from: 'from@example.com',
        replyTo: 'owner@example.com',
        subject: `Daily Notification Summary - ${new Date().toLocaleDateString()}`,
      });
      expect(new Set(to.split(','))).toEqual(new Set(admins.map((admin) => admin.email)));
      expect(text).toContain('24 Total Sent (24h) 87.5% Success Rate');
      expect(text).toContain(
        'Top 5 Notification Types LESSON REMINDER 24H 9 SONG MASTERY ACHIEVEMENT 5 ' +
          'ASSIGNMENT CREATED 4 LESSON CANCELLED 3 LESSON RECAP 2 Queue Status'
      );
      expect(text).toContain('Pending notifications: 2 Oldest notification: 2 hours ago');
    });

    it('says so when there was no mail and nothing waits', async () => {
      const { text } = await mailOf(summary);

      expect(text).toContain('0 Total Sent (24h) 0.0% Success Rate Queue Status');
      expect(text).toContain('Pending notifications: 0 ');
      expect(text).not.toContain('Oldest notification');
    });

    it.each([
      ['1 minute ago', MINUTE],
      ['59 minutes ago', 59 * MINUTE],
      ['1 hour ago', HOUR],
      ['23 hours ago', 23 * HOUR],
      ['1 day ago', DAY],
      ['3 days ago', 3 * DAY],
    ])('writes the age of the oldest waiting one as "%s"', async (age, ms) => {
      await queue([{ created_at: ago(ms) }]);

      expect((await mailOf(summary)).text).toContain(`Oldest notification: ${age} `);
    });

    it('sends nothing, and does not fail, when no admin may get mail', async () => {
      await withOnlyRows('profiles', [reader.id], summary);

      expect(mockMails).toEqual([]);
    });

    it('fails when the mail server refuses: the day is not done', async () => {
      mockSmtpError = new Error('421 try again later');

      await expect(
        withOnlyRows(
          'profiles',
          admins.map((admin) => admin.id),
          summary
        )
      ).rejects.toThrow('421 try again later');
    });
  });

  it.each([
    ['checkFailureRate', 'notification_log', checkFailureRate, 'Failed to check failure rate'],
    ['checkBounceRate', 'rpc/get_bounce_stats', checkBounceRate, 'Failed to check bounce rate'],
    ['checkQueueBacklog', 'notification_queue', checkQueueBacklog, 'Failed to check queue backlog'],
    [
      'sendDailyAdminSummary',
      'notification_log',
      sendDailyAdminSummary,
      'Failed to fetch daily summary data',
    ],
    [
      'sendDailyAdminSummary',
      'notification_queue',
      sendDailyAdminSummary,
      'Failed to fetch daily summary queue status',
    ],
    ['sendDailyAdminSummary', 'profiles', sendDailyAdminSummary, 'Failed to fetch admin emails'],
  ])('%s rejects and sends nothing when %s cannot be read', async (...args) => {
    const [, table, check, message] = args;
    const method = table.startsWith('rpc/') ? 'POST' : 'GET';

    await expect(withFailingRequest({ method, table }, check)).rejects.toThrow(message);
    expect(mockMails).toEqual([]);
  });
});
