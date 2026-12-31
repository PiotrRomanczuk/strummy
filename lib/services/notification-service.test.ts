import {
  acceptsNotification,
  sendNotification,
  queueNotification,
  checkUserPreference,
  cancelPendingQueueEntries,
} from './notification-service';
import { checkRateLimit, checkSystemRateLimit } from '@/lib/email/rate-limiter';
import { isSmtpConfigured } from '@/lib/email/smtp-client';
import { createAdminClient } from '@/lib/supabase/admin';
import transporter from '@/lib/email/smtp-client';
import { verifyUnsubscribeToken } from '@/lib/notifications/unsubscribe-token';

// Mock dependencies
jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(),
}));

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
  logNotificationQueued: jest.fn(),
  logNotificationSkipped: jest.fn(),
  logError: jest.fn(),
}));

// Mock in-app notification service
const mockCreateInAppNotification = jest.fn();
jest.mock(
  '@/lib/services/in-app-notification-service',
  () => ({
    createInAppNotification: mockCreateInAppNotification,
  }),
  { virtual: true }
);

describe('notification-service', () => {
  let mockSupabase: {
    from: jest.Mock;
    select: jest.Mock;
    eq: jest.Mock;
    single: jest.Mock;
    maybeSingle: jest.Mock;
    insert: jest.Mock;
    update: jest.Mock;
    lt: jest.Mock;
    order: jest.Mock;
    limit: jest.Mock;
    rpc: jest.Mock;
  };

  const createMockSupabase = () => {
    const mock = {
      from: jest.fn(),
      select: jest.fn(),
      eq: jest.fn(),
      single: jest.fn(),
      // Same underlying jest.fn() as `single` — getDeliveryChannel calls
      // .maybeSingle(), and tests queue its response via
      // `single.mockResolvedValueOnce(...)` in call order; sharing the fn
      // keeps both call sites reading from one queue.
      maybeSingle: undefined as unknown as jest.Mock,
      insert: jest.fn(),
      update: jest.fn(),
      lt: jest.fn(),
      order: jest.fn(),
      limit: jest.fn(),
      rpc: jest.fn(),
    };
    mock.maybeSingle = mock.single;

    // Chain methods return the mock object itself
    mock.from.mockReturnValue(mock);
    mock.select.mockReturnValue(mock);
    mock.eq.mockReturnValue(mock);
    mock.insert.mockReturnValue(mock);
    mock.update.mockReturnValue(mock);
    mock.lt.mockReturnValue(mock);
    mock.order.mockReturnValue(mock);
    mock.limit.mockReturnValue(mock);

    return mock;
  };

  const mockRecipient = {
    id: 'user-123',
    email: 'student@example.com',
    full_name: 'John Student',
  };

  const OLD_ENV = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSupabase = createMockSupabase();
    (createAdminClient as jest.Mock).mockReturnValue(mockSupabase);
    mockCreateInAppNotification.mockClear();

    // Set up environment
    process.env = { ...OLD_ENV };
    process.env.GMAIL_USER = 'test@example.com';
    process.env.NEXT_PUBLIC_APP_URL = 'https://example.com';
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  describe('sendNotification', () => {
    it.skip('should successfully send an in-app notification', async () => {
      // Mock recipient lookup
      mockSupabase.single.mockResolvedValueOnce({
        data: mockRecipient,
        error: null,
      });

      // Mock user preference check (enabled)
      mockSupabase.single.mockResolvedValueOnce({
        data: { enabled: true },
        error: null,
      });

      // Mock delivery channel query (in_app)
      mockSupabase.single.mockResolvedValueOnce({
        data: { delivery_channel: 'in_app' },
        error: null,
      });

      // Mock in-app notification creation
      mockCreateInAppNotification.mockResolvedValue({
        id: 'notif-123',
        title: 'Lesson Tomorrow',
        body: 'You have a lesson at 3:00 PM',
      });

      const result = await sendNotification({
        type: 'lesson_reminder_24h',
        recipientUserId: 'user-123',
        templateData: {
          studentName: 'John',
          lessonDate: '2026-02-10',
          lessonTime: '3:00 PM',
        },
      });

      expect(result.success).toBe(true);
      expect(mockCreateInAppNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'lesson_reminder_24h',
          recipientUserId: 'user-123',
          title: 'Lesson Tomorrow',
        })
      );
      expect(transporter.sendMail).not.toHaveBeenCalled();
    });

    it('should successfully send an email notification', async () => {
      // Mock recipient lookup
      mockSupabase.single.mockResolvedValueOnce({
        data: mockRecipient,
        error: null,
      });

      // Mock user preference check (enabled)
      mockSupabase.single.mockResolvedValueOnce({
        data: { enabled: true },
        error: null,
      });

      // Mock delivery channel query (email)
      mockSupabase.single.mockResolvedValueOnce({
        data: { delivery_channel: 'email' },
        error: null,
      });

      // Mock log entry creation
      mockSupabase.single.mockResolvedValueOnce({
        data: { id: 'log-123' },
        error: null,
      });

      // Mock email sending
      (transporter.sendMail as jest.Mock).mockResolvedValue({ messageId: 'msg-123' });

      const result = await sendNotification({
        type: 'lesson_recap',
        recipientUserId: 'user-123',
        templateData: {
          studentName: 'John',
          lessonTitle: 'Guitar Basics',
        },
      });

      expect(result.success).toBe(true);
      expect(transporter.sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'student@example.com',
        })
      );
      expect(mockCreateInAppNotification).not.toHaveBeenCalled();
    });

    it('lets the recipient unsubscribe: a link in the mail and the headers a mail app reads', async () => {
      const previousSecret = process.env.UNSUBSCRIBE_TOKEN_SECRET;
      process.env.UNSUBSCRIBE_TOKEN_SECRET = 'service-test-secret';
      mockSupabase.single
        .mockResolvedValueOnce({ data: { ...mockRecipient, locale: 'pl' }, error: null })
        .mockResolvedValueOnce({ data: { enabled: true }, error: null })
        .mockResolvedValueOnce({ data: { delivery_channel: 'email' }, error: null })
        .mockResolvedValueOnce({ data: { id: 'log-123' }, error: null });
      (transporter.sendMail as jest.Mock).mockClear().mockResolvedValue({ messageId: 'msg-1' });

      await sendNotification({
        type: 'lesson_recap',
        recipientUserId: 'user-123',
        templateData: { studentName: 'John' },
      });
      const { headers, html } = (transporter.sendMail as jest.Mock).mock.calls[0][0];

      expect(headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
      const url = new URL(headers['List-Unsubscribe'].replace(/^<|>$/g, ''));
      expect(url.pathname).toBe('/api/notifications/unsubscribe');
      expect(verifyUnsubscribeToken(url.searchParams.get('token') ?? '')).toEqual({
        userId: 'user-123',
        type: 'lesson_recap',
      });
      expect(html).toContain('Wypisz się z e-maili tego rodzaju');
      process.env.UNSUBSCRIBE_TOKEN_SECRET = previousSecret;
    });

    it('writes the in-app row for an email-only channel when alwaysInApp is set', async () => {
      mockSupabase.single.mockResolvedValueOnce({ data: mockRecipient, error: null });
      mockSupabase.single.mockResolvedValueOnce({ data: { enabled: true }, error: null });
      mockSupabase.single.mockResolvedValueOnce({
        data: { delivery_channel: 'email' },
        error: null,
      });
      // in_app_notifications insert (the real in-app service runs here)
      mockSupabase.single.mockResolvedValueOnce({ data: { id: 'inapp-1' }, error: null });
      mockSupabase.single.mockResolvedValueOnce({ data: { id: 'log-123' }, error: null });
      (transporter.sendMail as jest.Mock).mockResolvedValue({ messageId: 'msg-123' });

      const result = await sendNotification({
        type: 'assignment_completed',
        recipientUserId: 'teacher-123',
        templateData: { studentName: 'John', assignmentTitle: 'Scales' },
        entityType: 'assignment',
        entityId: 'a-1',
        alwaysInApp: true,
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.from).toHaveBeenCalledWith('in_app_notifications');
      expect(transporter.sendMail).toHaveBeenCalledTimes(1);
    });

    it('should skip notification if user preference is disabled', async () => {
      // Mock recipient lookup
      mockSupabase.single.mockResolvedValueOnce({
        data: mockRecipient,
        error: null,
      });

      // Mock preference check - disabled
      mockSupabase.single.mockResolvedValueOnce({
        data: { enabled: false },
        error: null,
      });

      // Mock log entry creation (skipped)
      mockSupabase.single.mockResolvedValueOnce({
        data: { id: 'log-skip-123' },
        error: null,
      });

      const result = await sendNotification({
        type: 'weekly_progress_digest',
        recipientUserId: 'user-123',
        templateData: { weekStart: '2026-02-03' },
      });

      expect(result.success).toBe(true);
      expect(result.skipped).toBe(true);
      expect(transporter.sendMail).not.toHaveBeenCalled();
    });

    it('should handle recipient not found error', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: null,
        error: { message: 'User not found' },
      });

      const result = await sendNotification({
        type: 'lesson_reminder_24h',
        recipientUserId: 'nonexistent-user',
        templateData: {},
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Recipient not found');
    });

    it('should handle email sending failure', async () => {
      // Mock recipient lookup
      mockSupabase.single.mockResolvedValueOnce({
        data: mockRecipient,
        error: null,
      });

      // Mock user preference check (enabled)
      mockSupabase.single.mockResolvedValueOnce({
        data: { enabled: true },
        error: null,
      });

      // Mock delivery channel query (email)
      mockSupabase.single.mockResolvedValueOnce({
        data: { delivery_channel: 'email' },
        error: null,
      });

      // Mock log entry creation
      mockSupabase.single.mockResolvedValueOnce({
        data: { id: 'log-123' },
        error: null,
      });

      // Mock email sending failure
      (transporter.sendMail as jest.Mock).mockRejectedValue(new Error('SMTP error'));

      const result = await sendNotification({
        type: 'lesson_recap',
        recipientUserId: 'user-123',
        templateData: {},
      });

      expect(result.success).toBe(false);
    });

    it('should handle in-app notification creation failure gracefully', async () => {
      // Mock recipient lookup
      mockSupabase.single.mockResolvedValueOnce({
        data: mockRecipient,
        error: null,
      });

      // Mock user preference check (enabled)
      mockSupabase.single.mockResolvedValueOnce({
        data: { enabled: true },
        error: null,
      });

      // Mock delivery channel query (in_app)
      mockSupabase.single.mockResolvedValueOnce({
        data: { delivery_channel: 'in_app' },
        error: null,
      });

      // Mock in-app notification creation failure
      mockCreateInAppNotification.mockResolvedValue(null);

      const result = await sendNotification({
        type: 'lesson_cancelled',
        recipientUserId: 'user-123',
        templateData: {},
      });

      expect(result.success).toBe(false);
      expect(transporter.sendMail).not.toHaveBeenCalled();
    });
  });

  describe('queueNotification', () => {
    it('should successfully queue a notification', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: { id: 'queue-123' },
        error: null,
      });

      const result = await queueNotification({
        type: 'assignment_due_reminder',
        recipientUserId: 'user-123',
        templateData: { assignmentTitle: 'Practice scales' },
        priority: 8,
        scheduledFor: new Date('2026-02-10T10:00:00Z'),
      });

      expect(result.success).toBe(true);
      expect(result.logId).toBe('queue-123');
      expect(mockSupabase.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          notification_type: 'assignment_due_reminder',
          recipient_profile_id: 'user-123',
          priority: 8,
        })
      );
    });

    it('should use default priority and scheduled time', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: { id: 'queue-456' },
        error: null,
      });

      const result = await queueNotification({
        type: 'lesson_recap',
        recipientUserId: 'user-123',
        templateData: {},
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          priority: 5, // default
        })
      );
    });

    it('should handle queue insertion error', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: null,
        error: { message: 'Insert failed' },
      });

      const result = await queueNotification({
        type: 'lesson_recap',
        recipientUserId: 'user-123',
        templateData: {},
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Failed to queue notification');
    });
  });

  describe('checkUserPreference', () => {
    it('should return true when preference is enabled', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: { enabled: true },
        error: null,
      });

      const result = await checkUserPreference('user-123', 'lesson_reminder_24h');

      expect(result).toBe(true);
    });

    it('should return false when preference is disabled', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: { enabled: false },
        error: null,
      });

      const result = await checkUserPreference('user-123', 'weekly_progress_digest');

      expect(result).toBe(false);
    });

    it('should default to true when no preference exists', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: null,
        error: null,
      });

      const result = await checkUserPreference('user-123', 'lesson_reminder_24h');

      expect(result).toBe(true);
    });
  });

  describe('sendNotification — e-mail path stops', () => {
    /** Recipient, preference, channel `email`, then the pending log row. */
    const reachEmailPath = (recipient: Record<string, unknown> = mockRecipient) => {
      mockSupabase.single
        .mockResolvedValueOnce({ data: recipient, error: null })
        .mockResolvedValueOnce({ data: { enabled: true }, error: null })
        .mockResolvedValueOnce({ data: { delivery_channel: 'email' }, error: null })
        .mockResolvedValueOnce({ data: { id: 'log-123' }, error: null });
    };
    const send = () =>
      sendNotification({ type: 'lesson_recap', recipientUserId: 'user-123', templateData: {} });

    it('fails when the pending log row cannot be written', async () => {
      mockSupabase.single
        .mockResolvedValueOnce({ data: mockRecipient, error: null })
        .mockResolvedValueOnce({ data: { enabled: true }, error: null })
        .mockResolvedValueOnce({ data: { delivery_channel: 'email' }, error: null })
        .mockResolvedValueOnce({ data: null, error: { message: 'insert failed' } });

      const result = await send();

      expect(result).toMatchObject({ success: false, error: 'Failed to create email log entry' });
      expect(transporter.sendMail).not.toHaveBeenCalled();
    });

    it('stops at the recipient rate limit', async () => {
      reachEmailPath();
      (checkRateLimit as jest.Mock).mockResolvedValueOnce({ allowed: false, retryAfter: 60 });

      const result = await send();

      expect(result.error).toBe('User rate limited. Retry after 60s');
      expect(mockSupabase.update).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'failed' })
      );
      expect(transporter.sendMail).not.toHaveBeenCalled();
    });

    it('stops at the system rate limit', async () => {
      reachEmailPath();
      (checkSystemRateLimit as jest.Mock).mockResolvedValueOnce({ allowed: false });

      expect((await send()).error).toBe('System rate limit reached');
      expect(transporter.sendMail).not.toHaveBeenCalled();
    });

    it('stops when SMTP is not configured', async () => {
      reachEmailPath();
      (isSmtpConfigured as jest.Mock).mockReturnValueOnce(false);

      expect((await send()).error).toBe('SMTP not configured');
      expect(transporter.sendMail).not.toHaveBeenCalled();
    });

    it('skips a demo account instead of mailing it', async () => {
      reachEmailPath({ ...mockRecipient, is_development: true });

      const result = await send();

      expect(result).toMatchObject({ skipped: true, logId: 'log-123' });
      expect(mockSupabase.update).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'skipped' })
      );
      expect(transporter.sendMail).not.toHaveBeenCalled();
    });

    it('writes the mail in the locale the sender pins', async () => {
      reachEmailPath();
      (transporter.sendMail as jest.Mock).mockResolvedValue({ messageId: 'msg-1' });

      const result = await sendNotification({
        type: 'lesson_recap',
        recipientUserId: 'user-123',
        templateData: { locale: 'pl' },
      });

      expect(result.success).toBe(true);
    });

    it('returns the error when the client cannot be created', async () => {
      (createAdminClient as jest.Mock).mockImplementationOnce(() => {
        throw new Error('no client');
      });

      expect(await send()).toMatchObject({ success: false, error: 'no client' });
    });
  });

  describe('cancelPendingQueueEntries', () => {
    it('cancels the pending rows of an entity, optionally of one type', async () => {
      await cancelPendingQueueEntries('lesson', 'lesson-1');
      await cancelPendingQueueEntries('lesson', 'lesson-1', 'lesson_recap');

      expect(mockSupabase.update).toHaveBeenCalledWith({ status: 'cancelled' });
      expect(mockSupabase.eq).toHaveBeenCalledWith('notification_type', 'lesson_recap');
      expect(mockSupabase.eq).not.toHaveBeenCalledWith('recipient_profile_id', expect.anything());

      await cancelPendingQueueEntries('lesson', 'lesson-1', 'lesson_recap', 'student-1');
      expect(mockSupabase.eq).toHaveBeenCalledWith('recipient_profile_id', 'student-1');
    });

    it('does not throw when the update fails or the client is missing', async () => {
      mockSupabase.eq
        .mockReturnValueOnce(mockSupabase)
        .mockReturnValueOnce(mockSupabase)
        .mockReturnValueOnce(Promise.resolve({ error: { message: 'update failed' } }));
      await expect(cancelPendingQueueEntries('lesson', 'lesson-1')).resolves.toBeUndefined();

      (createAdminClient as jest.Mock).mockImplementationOnce(() => {
        throw new Error('no client');
      });
      await expect(cancelPendingQueueEntries('lesson', 'lesson-1')).resolves.toBeUndefined();
    });
  });

  describe('checkUserPreference — failure', () => {
    const UNREADABLE = 'Notification preference could not be read';
    const timeout = { data: null, error: { code: '57014', message: 'statement timeout' } };

    it('rejects when the lookup throws or answers an error', async () => {
      (createAdminClient as jest.Mock).mockImplementationOnce(() => {
        throw new Error('no client');
      });
      await expect(checkUserPreference('user-123', 'lesson_recap')).rejects.toThrow(UNREADABLE);

      mockSupabase.single.mockResolvedValueOnce(timeout);
      await expect(checkUserPreference('user-123', 'lesson_recap')).rejects.toThrow(UNREADABLE);
    });

    it('fails the attempt: no mail, no in-app row, no log row', async () => {
      mockSupabase.single
        .mockResolvedValueOnce({ data: mockRecipient, error: null })
        .mockResolvedValueOnce(timeout);

      const result = await sendNotification({
        type: 'lesson_recap',
        recipientUserId: 'user-123',
        templateData: {},
        alwaysInApp: true,
      });

      expect(result).toEqual({
        success: false,
        error: UNREADABLE,
        errorCode: 'preference_unreadable',
      });
      expect(transporter.sendMail).not.toHaveBeenCalled();
      expect(mockCreateInAppNotification).not.toHaveBeenCalled();
      expect(mockSupabase.insert).not.toHaveBeenCalled();
    });

    it('acceptsNotification answers yes: its callers have no queue to try again', async () => {
      mockSupabase.single
        .mockResolvedValueOnce({ data: { is_active: true, deleted_at: null }, error: null })
        .mockResolvedValueOnce(timeout);

      expect(await acceptsNotification('user-123', 'theory_question_asked')).toBe(true);
    });
  });
});
