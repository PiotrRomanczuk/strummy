/**
 * retryFailedNotifications and the student e-mail switch: a parent's copy
 * (template_data.guardianFor) is student mail, so it is not retried while
 * student e-mails are switched off.
 *
 * @see lib/services/notification-queue-processor.ts
 */

import {
  processQueuedNotifications,
  retryFailedNotifications,
} from './notification-queue-processor';
import { checkUserPreference, sendNotification } from './notification-service';
import { checkRateLimit, checkSystemRateLimit } from '@/lib/email/rate-limiter';
import { isSmtpConfigured } from '@/lib/email/smtp-client';
import transporter from '@/lib/email/smtp-client';
import { renderNotificationHtml } from '@/lib/email/render-notification';
import { verifyUnsubscribeToken } from '@/lib/notifications/unsubscribe-token';
import {
  getRetryableNotifications,
  moveToDeadLetter,
  processDeadLetterQueue,
  shouldMoveToDeadLetter,
  updateNotificationRetry,
} from '@/lib/email/retry-handler';

let recipient: Record<string, unknown> | null;
const db = {
  throwOnCreate: false,
  claimed: { data: [] as unknown[] | null, error: null as unknown },
  sentRows: [] as unknown[],
  lookupError: null as unknown,
  updates: [] as { table: string; values: Record<string, unknown> }[],
};

jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
  createLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn() }),
}));

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    if (db.throwOnCreate) throw new Error('no client');
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      or: () => chain,
      gte: () => chain,
      order: () => chain,
      limit: async () => ({ data: db.lookupError ? null : db.sentRows, error: db.lookupError }),
      single: async () => ({ data: recipient, error: null }),
    };
    return {
      rpc: async () => db.claimed,
      from: (table: string) => ({
        ...chain,
        update: (values: Record<string, unknown>) => {
          db.updates.push({ table, values });
          return { eq: async () => ({ error: null }) };
        },
      }),
    };
  },
}));

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: jest.fn().mockResolvedValue({}) },
  isSmtpConfigured: jest.fn().mockReturnValue(true),
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'reply@example.com',
}));

jest.mock('@/lib/email/rate-limiter', () => ({
  checkRateLimit: jest.fn().mockResolvedValue({ allowed: true }),
  checkSystemRateLimit: jest.fn().mockResolvedValue({ allowed: true }),
}));

jest.mock('@/lib/email/retry-handler', () => ({
  getRetryableNotifications: jest.fn(),
  updateNotificationRetry: jest.fn(),
  processDeadLetterQueue: jest.fn().mockResolvedValue(0),
  shouldMoveToDeadLetter: jest.fn().mockReturnValue(false),
  moveToDeadLetter: jest.fn(),
}));

jest.mock('@/lib/email/render-notification', () => ({
  renderNotificationHtml: jest.fn().mockReturnValue('<p>html</p>'),
}));

jest.mock('@/lib/notifications/notification-logger', () => ({
  logBatchProcessed: jest.fn(),
  logError: jest.fn(),
  logInfo: jest.fn(),
}));

jest.mock('./notification-service', () => ({
  sendNotification: jest.fn(),
  checkUserPreference: jest.fn().mockResolvedValue(true),
}));

const failedMail = (templateData: Record<string, unknown>) => ({
  id: 'log-1',
  notification_type: 'assignment_created',
  recipient_profile_id: 'recipient-1',
  subject: 'Subject',
  retry_count: 0,
  template_data: templateData,
});

const OLD_ENV = process.env;

beforeEach(() => {
  jest.clearAllMocks();
  db.throwOnCreate = false;
  db.claimed = { data: [], error: null };
  db.sentRows = [];
  db.lookupError = null;
  db.updates = [];
  process.env = { ...OLD_ENV };
  delete process.env.STUDENT_EMAILS_ENABLED;
  delete process.env.STUDENT_EMAIL_TYPES;
  recipient = {
    id: 'recipient-1',
    email: 'mum@example.com',
    full_name: 'Anna',
    is_student: false,
    is_shadow: false,
    invite_email: null,
    locale: 'en',
  };
});

afterAll(() => {
  process.env = OLD_ENV;
});

describe('retryFailedNotifications', () => {
  it("does not retry a parent's copy while student e-mails are disabled", async () => {
    (getRetryableNotifications as jest.Mock).mockResolvedValue([
      failedMail({ guardianFor: 'Emma' }),
    ]);

    const result = await retryFailedNotifications();

    expect(transporter.sendMail).not.toHaveBeenCalled();
    expect(updateNotificationRetry).toHaveBeenCalledWith(
      'log-1',
      'failed',
      1,
      'Student emails disabled'
    );
    expect(result.failed).toBe(1);
  });

  it("retries a parent's copy once student e-mails are enabled", async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    (getRetryableNotifications as jest.Mock).mockResolvedValue([
      failedMail({ guardianFor: 'Emma' }),
    ]);

    const result = await retryFailedNotifications();

    expect(transporter.sendMail).toHaveBeenCalledTimes(1);
    expect(result.retried).toBe(1);
  });

  it('a retried mail can be unsubscribed from like the first one', async () => {
    process.env.UNSUBSCRIBE_TOKEN_SECRET = 'retry-test-secret';
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);

    await retryFailedNotifications();

    expect(renderNotificationHtml).toHaveBeenCalledWith(
      'assignment_created',
      {},
      expect.objectContaining({ id: 'recipient-1' }),
      'en'
    );
    const { headers } = (transporter.sendMail as jest.Mock).mock.calls[0][0];
    expect(headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    const url = new URL(headers['List-Unsubscribe'].replace(/^<|>$/g, ''));
    expect(verifyUnsubscribeToken(url.searchParams.get('token') ?? '')).toEqual({
      userId: 'recipient-1',
      type: 'assignment_created',
    });
  });

  it('does not retry a mail the person has switched off since it failed', async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);
    (checkUserPreference as jest.Mock).mockResolvedValueOnce(false);

    const result = await retryFailedNotifications();

    expect(checkUserPreference).toHaveBeenCalledWith('recipient-1', 'assignment_created');
    expect(transporter.sendMail).not.toHaveBeenCalled();
    expect(db.updates).toEqual([
      {
        table: 'notification_log',
        values: { status: 'skipped', error_message: 'User preference disabled' },
      },
    ]);
    expect(result).toEqual({ retried: 0, failed: 0, deadLettered: 0 });
  });

  it('tries again later when the preference cannot be read', async () => {
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);
    (checkUserPreference as jest.Mock).mockRejectedValueOnce(new Error('unreadable'));

    expect(await retryFailedNotifications()).toMatchObject({ retried: 0, failed: 1 });
    expect(transporter.sendMail).not.toHaveBeenCalled();
    expect(updateNotificationRetry).toHaveBeenCalledWith('log-1', 'failed', 1, 'unreadable');
  });

  it('still retries an ordinary non-student mail while student e-mails are disabled', async () => {
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);

    const result = await retryFailedNotifications();

    expect(transporter.sendMail).toHaveBeenCalledTimes(1);
    expect(result.retried).toBe(1);
  });
});

describe('retryFailedNotifications — skips and failures', () => {
  it('processes the dead-letter queue when nothing is retryable', async () => {
    (getRetryableNotifications as jest.Mock).mockResolvedValue([]);
    (processDeadLetterQueue as jest.Mock).mockResolvedValueOnce(3);

    expect(await retryFailedNotifications()).toEqual({ retried: 0, failed: 0, deadLettered: 3 });
  });

  it('moves a mail past its retry limit to the dead letter queue', async () => {
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);
    (shouldMoveToDeadLetter as jest.Mock).mockReturnValueOnce(true);

    await retryFailedNotifications();

    expect(moveToDeadLetter).toHaveBeenCalledWith('log-1', 'Maximum retry attempts exceeded');
    expect(transporter.sendMail).not.toHaveBeenCalled();
  });

  it('skips a mail whose recipient no longer exists', async () => {
    recipient = null;
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);

    expect(await retryFailedNotifications()).toMatchObject({ retried: 0, failed: 0 });
    expect(transporter.sendMail).not.toHaveBeenCalled();
  });

  it('marks a mail to an undeliverable recipient as skipped', async () => {
    recipient = { ...recipient, is_development: true };
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);

    await retryFailedNotifications();

    expect(transporter.sendMail).not.toHaveBeenCalled();
    expect(db.updates).toContainEqual({
      table: 'notification_log',
      values: expect.objectContaining({ status: 'skipped' }),
    });
  });

  it('skips a recipient over the rate limit and stops at the system limit', async () => {
    (getRetryableNotifications as jest.Mock).mockResolvedValue([
      failedMail({}),
      { ...failedMail({}), id: 'log-2' },
      { ...failedMail({}), id: 'log-3' },
    ]);
    (checkRateLimit as jest.Mock).mockResolvedValueOnce({ allowed: false });
    (checkSystemRateLimit as jest.Mock).mockResolvedValueOnce({ allowed: false });

    const result = await retryFailedNotifications();

    expect(checkRateLimit).toHaveBeenCalledTimes(2);
    expect(transporter.sendMail).not.toHaveBeenCalled();
    expect(result.retried).toBe(0);
  });

  it('records a failure when SMTP is not configured', async () => {
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);
    (isSmtpConfigured as jest.Mock).mockReturnValueOnce(false);

    const result = await retryFailedNotifications();

    expect(updateNotificationRetry).toHaveBeenCalledWith(
      'log-1',
      'failed',
      1,
      'SMTP not configured'
    );
    expect(result.failed).toBe(1);
  });

  it('records the transport error when sending throws', async () => {
    (getRetryableNotifications as jest.Mock).mockResolvedValue([failedMail({})]);
    (transporter.sendMail as jest.Mock).mockRejectedValueOnce(new Error('smtp down'));

    const result = await retryFailedNotifications();

    expect(updateNotificationRetry).toHaveBeenCalledWith('log-1', 'failed', 1, 'smtp down');
    expect(result.failed).toBe(1);
  });

  it('rejects when the run itself fails', async () => {
    db.throwOnCreate = true;

    await expect(retryFailedNotifications()).rejects.toThrow('no client');
  });

  it('runs the dead-letter step and rejects when the retry list cannot be read', async () => {
    (getRetryableNotifications as jest.Mock).mockRejectedValueOnce(new Error('unreadable log'));
    (processDeadLetterQueue as jest.Mock).mockClear();

    await expect(retryFailedNotifications()).rejects.toThrow('unreadable log');
    expect(processDeadLetterQueue).toHaveBeenCalled();
  });
});

describe('processQueuedNotifications', () => {
  const queued = (over: Record<string, unknown> = {}) => ({
    id: 'q-1',
    notification_type: 'lesson_recap',
    recipient_profile_id: 'recipient-1',
    template_data: {},
    entity_type: 'lesson',
    entity_id: 'lesson-1',
    priority: 5,
    ...over,
  });
  const queueStatuses = () =>
    db.updates.filter((u) => u.table === 'notification_queue').map((u) => u.values.status);

  it('rejects when the queue cannot be claimed', async () => {
    db.claimed = { data: null, error: { message: 'rpc failed' } };

    await expect(processQueuedNotifications()).rejects.toThrow(
      'Failed to fetch queued notifications'
    );
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('returns zeros when there is nothing to claim', async () => {
    db.claimed = { data: [], error: null };
    expect(await processQueuedNotifications()).toEqual({ processed: 0, failed: 0 });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('cancels a row whose entity was already mailed', async () => {
    db.claimed = { data: [queued()], error: null };
    db.sentRows = [{ id: 'log-1' }];

    expect(await processQueuedNotifications()).toEqual({ processed: 1, failed: 0 });
    expect(sendNotification).not.toHaveBeenCalled();
    expect(queueStatuses()).toEqual(['cancelled']);
  });

  it('sends when the duplicate lookup fails: a second copy is better than none', async () => {
    db.claimed = { data: [queued()], error: null };
    db.lookupError = { message: 'connection failure' };
    (sendNotification as jest.Mock).mockResolvedValueOnce({ success: true });

    expect(await processQueuedNotifications()).toEqual({ processed: 1, failed: 0 });
    expect(queueStatuses()).toEqual(['sent']);
  });

  it('marks rows sent or failed from the send result', async () => {
    db.claimed = {
      data: [queued(), queued({ id: 'q-2', entity_type: null, entity_id: null })],
      error: null,
    };
    (sendNotification as jest.Mock)
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false });

    expect(await processQueuedNotifications(10)).toEqual({ processed: 1, failed: 1 });
    expect(queueStatuses()).toEqual(['sent', 'failed']);
  });

  it('leaves a row pending when the preference could not be read', async () => {
    db.claimed = { data: [queued(), queued({ id: 'q-2' })], error: null };
    (sendNotification as jest.Mock)
      .mockResolvedValueOnce({ success: false, errorCode: 'preference_unreadable' })
      .mockResolvedValueOnce({ success: true });

    expect(await processQueuedNotifications()).toEqual({ processed: 1, failed: 1 });
    expect(queueStatuses()).toEqual(['sent']);
  });

  it("sends a queued parent's copy as one, a payer's notice as an ordinary mail", async () => {
    const template_data = { guardianFor: 'Emma' };
    db.claimed = {
      data: [
        queued({ template_data }),
        queued({ template_data, notification_type: 'payment_requested', entity_id: null }),
        queued(),
      ],
      error: null,
    };
    (sendNotification as jest.Mock).mockResolvedValue({ success: true });

    await processQueuedNotifications();

    const calls = (sendNotification as jest.Mock).mock.calls;
    expect(calls.map(([params]) => params.isGuardianCopy)).toEqual([true, false, false]);
  });

  it('hands alwaysInApp back to the send, and keeps it out of the template', async () => {
    db.claimed = {
      data: [queued({ template_data: { summary: 'x', alwaysInApp: true } }), queued()],
      error: null,
    };
    (sendNotification as jest.Mock).mockResolvedValue({ success: true });

    await processQueuedNotifications();

    expect((sendNotification as jest.Mock).mock.calls.map(([params]) => params)).toEqual([
      expect.objectContaining({ alwaysInApp: true, templateData: { summary: 'x' } }),
      expect.objectContaining({ alwaysInApp: false, templateData: {} }),
    ]);
  });

  it('marks a row failed when sending throws', async () => {
    db.claimed = { data: [queued()], error: null };
    (sendNotification as jest.Mock).mockRejectedValueOnce(new Error('boom'));

    expect(await processQueuedNotifications()).toEqual({ processed: 0, failed: 1 });
    expect(queueStatuses()).toEqual(['failed']);
  });

  it('rejects when the run itself fails', async () => {
    db.throwOnCreate = true;

    await expect(processQueuedNotifications()).rejects.toThrow('no client');
  });
});

/** The real retry handler on the same stand-in client. */
describe('retry-handler reads', () => {
  const handler = jest.requireActual<typeof import('@/lib/email/retry-handler')>(
    '@/lib/email/retry-handler'
  );

  afterEach(() => {
    db.lookupError = null;
    db.sentRows = [];
    db.throwOnCreate = false;
  });

  it.each([
    'getRetryableNotifications',
    'getDeadLetterCandidates',
    'processDeadLetterQueue',
  ] as const)('%s rejects when the log cannot be read', async (read) => {
    db.lookupError = { message: 'statement timeout' };

    await expect(handler[read]()).rejects.toThrow('Failed to fetch');
  });

  it('answers an empty list for an empty log', async () => {
    db.sentRows = [];

    await expect(handler.getRetryableNotifications()).resolves.toEqual([]);
  });
});
