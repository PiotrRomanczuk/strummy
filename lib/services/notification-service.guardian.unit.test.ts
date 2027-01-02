/**
 * sendNotification and the parent's copy: the copy is sent at all, it obeys the
 * student e-mail switch, and a failed student mail is never reported as sent.
 *
 * @see lib/services/notification-service.ts
 */

import { sendNotification } from './notification-service';
import transporter from '@/lib/email/smtp-client';
import type { SendNotificationParams } from '@/types/notifications';

const STUDENT = 'student-1';
const PARENT = 'parent-1';

let profiles: Record<string, Record<string, unknown>>;
/** Whose preference the database fails to answer for. */
let unreadable: string | null;

const mockQueue = jest.fn();
jest.mock('@/lib/notifications/queue-notification', () => ({
  queueNotification: (...args: unknown[]) => mockQueue(...args),
}));

jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn() }),
}));

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const chain: Record<string, unknown> = {
        select: () => chain,
        insert: () => chain,
        update: () => chain,
        eq: (column: string, value: unknown) => {
          filters[column] = value;
          return chain;
        },
        single: async () => {
          if (table === 'profiles') return { data: profiles[filters.id as string], error: null };
          if (table === 'notification_log') return { data: { id: 'log-1' }, error: null };
          return { data: null, error: { message: 'none' } };
        },
        maybeSingle: async () => ({
          data: table === 'profiles' ? (profiles[filters.id as string] ?? null) : null,
          error:
            table === 'notification_preferences' && filters.profile_id === unreadable
              ? { code: '57014' }
              : null,
        }),
      };
      return chain;
    },
  }),
}));

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: jest.fn() },
  isSmtpConfigured: jest.fn().mockReturnValue(true),
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'reply@example.com',
}));

jest.mock('@/lib/email/rate-limiter', () => ({
  checkRateLimit: jest.fn().mockResolvedValue({ allowed: true }),
  checkSystemRateLimit: jest.fn().mockResolvedValue({ allowed: true }),
}));

jest.mock('@/lib/notifications/notification-logger', () => ({
  logNotificationSent: jest.fn(),
  logNotificationFailed: jest.fn(),
  logNotificationQueued: jest.fn(),
  logNotificationSkipped: jest.fn(),
  logError: jest.fn(),
}));

const mockCreateInApp = jest.fn();
jest.mock('@/lib/services/in-app-notification-service', () => ({
  createInAppNotification: (...args: unknown[]) => mockCreateInApp(...args),
}));

jest.mock('@/lib/services/notification-helpers', () => ({
  getDeliveryChannel: jest.fn().mockResolvedValue('email'),
  getNotificationSubject: jest.fn().mockReturnValue('Subject'),
  getNotificationHtml: jest.fn().mockResolvedValue('<p>html</p>'),
}));

const sendMail = transporter.sendMail as jest.Mock;

const reminder = (): SendNotificationParams => ({
  type: 'lesson_reminder_24h',
  recipientUserId: STUDENT,
  templateData: { studentName: 'Emma', lessonDate: 'Monday' },
  entityType: 'lesson',
  entityId: 'lesson-1',
});

const recipient = (id: string, email: string, isStudent: boolean) => ({
  id,
  email,
  full_name: id,
  is_student: isStudent,
  is_shadow: false,
  invite_email: null,
  locale: 'en',
});

const inAppFor = (id: string) =>
  mockCreateInApp.mock.calls.map(([arg]) => arg).filter((arg) => arg.recipientUserId === id);

const mailedTo = () => sendMail.mock.calls.map(([arg]) => arg.to);

const OLD_ENV = process.env;

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { ...OLD_ENV };
  delete process.env.STUDENT_EMAILS_ENABLED;
  delete process.env.STUDENT_EMAIL_TYPES;
  mockCreateInApp.mockResolvedValue({ id: 'in-app-1' });
  sendMail.mockResolvedValue({});
  mockQueue.mockResolvedValue({ success: true, logId: 'queue-1' });
  unreadable = null;
  profiles = {
    [STUDENT]: {
      ...recipient(STUDENT, 'kid@example.com', true),
      full_name: 'Emma Kowalska',
      parent_id: PARENT,
    },
    [PARENT]: {
      ...recipient(PARENT, 'mum@example.com', false),
      full_name: 'Anna Kowalska',
      is_parent: true,
    },
  };
});

afterAll(() => {
  process.env = OLD_ENV;
});

describe('sendNotification parent copy', () => {
  it('is sent to the linked parent as well as to the student', async () => {
    await sendNotification(reminder());
    expect(inAppFor(STUDENT)).toHaveLength(1);
    expect(inAppFor(PARENT)).toHaveLength(1);
  });

  it('stays in-app only while student e-mails are disabled', async () => {
    const result = await sendNotification(reminder());

    expect(result.success).toBe(true);
    expect(sendMail).not.toHaveBeenCalled();
    expect(inAppFor(PARENT)).toEqual([
      expect.objectContaining({
        recipientUserId: PARENT,
        body: 'Emma has a lesson at the scheduled time',
        actionUrl: '/dashboard',
        preferActionUrl: true,
      }),
    ]);
  });

  it('is e-mailed once student e-mails are enabled', async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    await sendNotification(reminder());
    expect(mailedTo()).toEqual(expect.arrayContaining(['mum@example.com', 'kid@example.com']));
  });

  it('is e-mailed alone to a child without an address of their own', async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    profiles[STUDENT].email = null;

    const result = await sendNotification(reminder());

    expect(mailedTo()).toEqual(['mum@example.com']);
    expect(result.success).toBe(true);
  });

  it("waits for the next attempt when the student's preference cannot be read", async () => {
    unreadable = STUDENT;

    expect(await sendNotification(reminder())).toMatchObject({
      success: false,
      errorCode: 'preference_unreadable',
    });
    expect(mockCreateInApp).not.toHaveBeenCalled();
    expect(mockQueue).not.toHaveBeenCalled();
  });

  it("queues only the copy when the parent's preference cannot be read", async () => {
    unreadable = PARENT;

    expect(await sendNotification(reminder())).toEqual({
      success: true,
      isParentCopyQueued: true,
    });
    expect(inAppFor(STUDENT)).toHaveLength(1);
    expect(inAppFor(PARENT)).toHaveLength(0);
    expect(mockQueue).toHaveBeenCalledTimes(1);
    expect(mockQueue).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientUserId: PARENT,
        templateData: expect.objectContaining({ guardianFor: 'Emma' }),
      })
    );
  });

  it('a queued copy alone, to a child without an address, is not a delivery', async () => {
    unreadable = PARENT;
    profiles[STUDENT].email = null;

    expect(await sendNotification(reminder())).toMatchObject({
      success: true,
      skipped: true,
      isParentCopyQueued: true,
    });

    mockQueue.mockResolvedValue({ success: false, error: 'Failed to queue notification' });
    expect(await sendNotification(reminder())).toMatchObject({
      success: false,
      errorCode: 'no_email_address',
    });
  });

  it('does not report a student mail that failed to send as sent', async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    sendMail.mockImplementation(async ({ to }: { to: string }) => {
      if (to === 'kid@example.com') throw new Error('SMTP connection refused');
      return {};
    });

    const result = await sendNotification(reminder());

    expect(mailedTo()).toContain('mum@example.com');
    expect(result.success).toBe(false);
  });
});

describe.each(['lesson_cancelled', 'lesson_rescheduled'] as const)('%s', (type) => {
  const change = () => sendNotification({ ...reminder(), type });

  it('is mailed to the student and the parent, and never put into the inbox a second time', async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    expect(await change()).toMatchObject({ success: true });
    expect(mailedTo().sort()).toEqual(['kid@example.com', 'mum@example.com']);
    expect(mockCreateInApp).not.toHaveBeenCalled();
  });

  it('sends nothing while student e-mails are disabled, whoever takes the lesson', async () => {
    profiles[STUDENT].is_student = false;
    expect(await change()).toMatchObject({ success: true, skipped: true });
    expect(sendMail).not.toHaveBeenCalled();
    expect(mockCreateInApp).not.toHaveBeenCalled();
  });
});
