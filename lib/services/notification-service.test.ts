/**
 * What `sendNotification` does with one recipient when something is switched off,
 * limited or broken. Who gets what on the real database:
 * notification-recipients.rls.test.ts. Queueing: lib/notifications/queue-notification.unit.test.ts.
 */
import {
  acceptsNotification,
  cancelPendingQueueEntries,
  checkUserPreference,
  sendNotification,
} from './notification-service';
import { checkRateLimit, checkSystemRateLimit } from '@/lib/email/rate-limiter';
import transporter, { isSmtpConfigured } from '@/lib/email/smtp-client';
import { verifyUnsubscribeToken } from '@/lib/notifications/unsubscribe-token';
import { createAdminClient } from '@/lib/supabase/admin';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: jest.fn() },
  isSmtpConfigured: jest.fn().mockReturnValue(true),
}));

jest.mock('@/lib/email/rate-limiter', () => ({
  checkRateLimit: jest.fn().mockResolvedValue({ allowed: true }),
  checkSystemRateLimit: jest.fn().mockResolvedValue({ allowed: true }),
}));

jest.mock('@/lib/notifications/notification-logger', () => ({
  logNotificationSent: jest.fn(),
  logNotificationFailed: jest.fn(),
  logNotificationSkipped: jest.fn(),
  logError: jest.fn(),
}));

const mockCreateInApp = jest.fn();
jest.mock('@/lib/services/in-app-notification-service', () => ({
  createInAppNotification: (...args: unknown[]) => mockCreateInApp(...args),
}));

type Row = Record<string, unknown>;
type Answer = { data: Row | null; error: { message: string; code?: string } | null };
type Write = { table: string; kind: 'insert' | 'update'; values: Row; filters: Row };

const RECIPIENT = { id: 'user-123', email: 'student@example.com', full_name: 'John Student' };
const LOG_ID = 'log-123';

/** What each table answers, whatever the order of the questions; tests replace one. */
let answers: Record<string, Answer>;
let writes: Write[];

const found = (data: Row | null): Answer => ({ data, error: null });
const failed = (message: string, code?: string): Answer => ({
  data: null,
  error: { message, code },
});

function fakeQuery(table: string) {
  const filters: Row = {};
  const answer = async () => answers[table] ?? failed(`unexpected table ${table}`);
  const write = (kind: Write['kind']) => (values: Row) => {
    writes.push({ table, kind, values, filters });
    return query;
  };
  const query = {
    select: () => query,
    insert: write('insert'),
    update: write('update'),
    eq: (column: string, value: unknown) => {
      filters[column] = value;
      return query;
    },
    single: answer,
    maybeSingle: answer,
    then: (resolve: (value: Answer) => void) => void answer().then(resolve),
  };
  return query;
}

const clientIsMissing = () =>
  (createAdminClient as jest.Mock).mockImplementation(() => {
    throw new Error('no client');
  });

/** The notification_log row as the writes left it; undefined when none was made. */
function logRow(): Row | undefined {
  const own = writes.filter(({ table }) => table === 'notification_log');
  for (const { kind, filters } of own)
    if (kind === 'update') expect(filters).toEqual({ id: LOG_ID });
  return own.length > 0 ? Object.assign({}, ...own.map(({ values }) => values)) : undefined;
}

const sendMail = transporter.sendMail as jest.Mock;

const send = (overrides: Partial<Parameters<typeof sendNotification>[0]> = {}) =>
  sendNotification({
    type: 'lesson_recap',
    recipientUserId: RECIPIENT.id,
    templateData: { studentName: 'John', lessonTitle: 'Guitar Basics' },
    ...overrides,
  });

const OLD_ENV = process.env;

beforeEach(() => {
  jest.clearAllMocks();
  process.env = {
    ...OLD_ENV,
    NEXT_PUBLIC_APP_URL: 'https://example.com',
    UNSUBSCRIBE_TOKEN_SECRET: 'service-test-secret',
  };
  writes = [];
  answers = {
    profiles: found(RECIPIENT),
    notification_preferences: found({ enabled: true, delivery_channel: 'email' }),
    notification_log: found({ id: LOG_ID }),
    notification_queue: found(null),
  };
  (createAdminClient as jest.Mock).mockReset().mockReturnValue({ from: fakeQuery });
  sendMail.mockReset().mockResolvedValue({ messageId: 'msg-1' });
  mockCreateInApp.mockReset().mockResolvedValue({ id: 'in-app-1' });
});

afterAll(() => {
  process.env = OLD_ENV;
});

describe('sendNotification — channels', () => {
  it('mails the recipient and logs it as sent, without an in-app row', async () => {
    expect(await send()).toMatchObject({ success: true });

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: RECIPIENT.email, subject: 'Lesson Recap: Guitar Basics' })
    );
    expect(logRow()).toMatchObject({
      status: 'sent',
      recipient_profile_id: RECIPIENT.id,
      recipient_email: RECIPIENT.email,
      notification_type: 'lesson_recap',
    });
    expect(mockCreateInApp).not.toHaveBeenCalled();
  });

  it('writes the in-app row for an email-only channel when alwaysInApp is set', async () => {
    const result = await send({
      type: 'assignment_completed',
      templateData: { studentName: 'John', assignmentTitle: 'Scales' },
      entityType: 'assignment',
      entityId: 'a-1',
      alwaysInApp: true,
    });

    expect(result.success).toBe(true);
    expect(mockCreateInApp).toHaveBeenCalledTimes(1);
    expect(mockCreateInApp).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'assignment_completed',
        recipientUserId: RECIPIENT.id,
        entityType: 'assignment',
        entityId: 'a-1',
      })
    );
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('fails when the channel is in-app only and the row cannot be written', async () => {
    answers.notification_preferences = found({ enabled: true, delivery_channel: 'in_app' });
    mockCreateInApp.mockResolvedValue(null);

    expect((await send()).success).toBe(false);
    expect(mockCreateInApp).toHaveBeenCalledTimes(1);
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe('sendNotification — the mail', () => {
  it('lets the recipient unsubscribe: a link in the mail and the headers a mail app reads', async () => {
    answers.profiles = found({ ...RECIPIENT, locale: 'pl' });

    await send();
    const { headers, html } = sendMail.mock.calls[0][0];

    expect(headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    const url = new URL(headers['List-Unsubscribe'].replace(/^<|>$/g, ''));
    expect(url.pathname).toBe('/api/notifications/unsubscribe');
    expect(verifyUnsubscribeToken(url.searchParams.get('token') ?? '')).toEqual({
      userId: RECIPIENT.id,
      type: 'lesson_recap',
    });
    expect(html).toContain('Wypisz się z e-maili tego rodzaju');
  });

  it.each([
    ['pl', 'en', 'Podsumowanie lekcji: Blues', 'Podsumowanie lekcji'],
    ['en', 'pl', 'Lesson Recap: Blues', 'Lesson summary'],
  ])(
    "is in the language the sender pins (%s), not in the recipient's (%s)",
    async (pinned, own, subject, heading) => {
      answers.profiles = found({ ...RECIPIENT, locale: own });

      await send({ templateData: { lessonTitle: 'Blues', locale: pinned } });

      const mail = sendMail.mock.calls[0][0];
      expect(mail.subject).toBe(subject);
      expect(mail.html).toContain(heading);
    }
  );
});

describe('sendNotification — nothing is mailed', () => {
  afterEach(() => {
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('when the recipient switched the type off; the log says skipped', async () => {
    answers.notification_preferences = found({ enabled: false, delivery_channel: 'email' });

    expect(await send()).toEqual({ success: true, skipped: true, logId: LOG_ID });
    expect(logRow()).toMatchObject({ status: 'skipped' });
    expect(mockCreateInApp).not.toHaveBeenCalled();
  });

  it('when the recipient does not exist', async () => {
    answers.profiles = failed('User not found');

    expect(await send()).toMatchObject({ success: false, error: 'Recipient not found' });
    expect(writes).toEqual([]);
  });

  it('when the pending log row cannot be written', async () => {
    answers.notification_log = failed('insert failed');

    expect(await send()).toMatchObject({
      success: false,
      error: 'Failed to create email log entry',
    });
  });

  it.each([
    [
      'at the recipient rate limit',
      () => (checkRateLimit as jest.Mock).mockResolvedValueOnce({ allowed: false, retryAfter: 60 }),
      'User rate limited. Retry after 60s',
    ],
    [
      'at the system rate limit',
      () => (checkSystemRateLimit as jest.Mock).mockResolvedValueOnce({ allowed: false }),
      'System rate limit reached',
    ],
    [
      'when SMTP is not configured',
      () => (isSmtpConfigured as jest.Mock).mockReturnValueOnce(false),
      'SMTP not configured',
    ],
  ])('%s; the log says failed and why', async (_when, arrange, error) => {
    arrange();

    expect(await send()).toMatchObject({ success: false, error, logId: LOG_ID });
    expect(logRow()).toMatchObject({ status: 'failed', error_message: error });
  });

  it('to a demo account; the log says skipped and why', async () => {
    answers.profiles = found({ ...RECIPIENT, is_development: true });

    expect(await send()).toMatchObject({ skipped: true, logId: LOG_ID });
    expect(logRow()).toMatchObject({
      status: 'skipped',
      error_message: expect.stringMatching(/^skipped_demo/),
    });
  });

  it('when the client cannot be created', async () => {
    clientIsMissing();

    expect(await send()).toMatchObject({ success: false, error: 'no client' });
  });
});

it('a mail the server refuses is a failure, and the log says why', async () => {
  sendMail.mockRejectedValue(new Error('SMTP error'));

  expect((await send()).success).toBe(false);
  expect(logRow()).toMatchObject({ status: 'failed', error_message: 'SMTP error' });
});

describe('checkUserPreference', () => {
  const check = () => checkUserPreference(RECIPIENT.id, 'lesson_recap');
  const UNREADABLE = 'Notification preference could not be read';
  const timeout = failed('statement timeout', '57014');

  it.each([
    ['on', { enabled: true }, true],
    ['off', { enabled: false }, false],
    ['on without a row', null, true],
  ])('is %s', async (_state, row, expected) => {
    answers.notification_preferences = found(row);

    expect(await check()).toBe(expected);
  });

  it('rejects when the lookup answers an error or throws', async () => {
    answers.notification_preferences = timeout;
    await expect(check()).rejects.toThrow(UNREADABLE);

    clientIsMissing();
    await expect(check()).rejects.toThrow(UNREADABLE);
  });

  it('unreadable fails the attempt: no mail, no in-app row, no log row', async () => {
    answers.notification_preferences = timeout;

    expect(await send({ alwaysInApp: true })).toEqual({
      success: false,
      error: UNREADABLE,
      errorCode: 'preference_unreadable',
    });
    expect(sendMail).not.toHaveBeenCalled();
    expect(mockCreateInApp).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('unreadable counts as on for acceptsNotification: its callers have no queue to try again', async () => {
    answers.profiles = found({ is_active: true, deleted_at: null });
    answers.notification_preferences = timeout;

    expect(await acceptsNotification(RECIPIENT.id, 'theory_question_asked')).toBe(true);
  });
});

describe('cancelPendingQueueEntries', () => {
  const pending = { entity_type: 'lesson', entity_id: 'lesson-1', status: 'pending' };

  it.each([
    ['of an entity', [], {}],
    ['of one type', ['lesson_recap'], { notification_type: 'lesson_recap' }],
    [
      'of one type for one recipient',
      ['lesson_recap', 'student-1'],
      { notification_type: 'lesson_recap', recipient_profile_id: 'student-1' },
    ],
  ] as const)('cancels the pending rows %s and no others', async (_which, narrowed, filters) => {
    await cancelPendingQueueEntries('lesson', 'lesson-1', ...narrowed);

    expect(writes).toEqual([
      {
        table: 'notification_queue',
        kind: 'update',
        values: { status: 'cancelled' },
        filters: { ...pending, ...filters },
      },
    ]);
  });

  it('does not throw when the update fails or the client is missing', async () => {
    answers.notification_queue = failed('update failed');
    await expect(cancelPendingQueueEntries('lesson', 'lesson-1')).resolves.toBeUndefined();

    clientIsMissing();
    await expect(cancelPendingQueueEntries('lesson', 'lesson-1')).resolves.toBeUndefined();
  });
});
