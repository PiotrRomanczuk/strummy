import {
  combineWithParentCopy,
  guardianInAppContent,
  sendParentCopy,
} from './notification-guardian';
import type { NotificationType, SendNotificationParams } from '@/types/notifications';

const mockLogError = jest.fn();

jest.mock('@/lib/logger', () => ({
  createLogger: () => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: (...args: unknown[]) => mockLogError(...args),
  }),
}));

type Row = Record<string, unknown> | null;
let profiles: Record<string, Row>;
let adminThrows = false;
let lookups: string[];

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => {
      const filters: Record<string, unknown> = {};
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: (column: string, value: unknown) => {
          filters[column] = value;
          return chain;
        },
        maybeSingle: async () => {
          if (adminThrows) throw new Error('network down');
          lookups.push(String(filters.id));
          return { data: profiles[filters.id as string] ?? null, error: null };
        },
      };
      return chain;
    },
  }),
}));

const STUDENT = 'student-1';
const PARENT = 'parent-1';

const reminder = (overrides: Partial<SendNotificationParams> = {}): SendNotificationParams => ({
  type: 'lesson_reminder_24h',
  recipientUserId: STUDENT,
  templateData: { studentName: 'Emma', lessonDate: 'Monday' },
  entityType: 'lesson',
  entityId: 'lesson-1',
  ...overrides,
});

const send = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  adminThrows = false;
  lookups = [];
  send.mockReset().mockResolvedValue({ success: true, logId: 'log-parent' });
  profiles = {
    [STUDENT]: { full_name: 'Emma Kowalska', parent_id: PARENT },
    [PARENT]: { id: PARENT, full_name: 'Anna Kowalska', is_parent: true },
  };
});

describe('sendParentCopy — who is copied', () => {
  it('finds no parent for a student whose profile is missing, without sending', async () => {
    profiles = {};
    await expect(sendParentCopy(reminder(), send)).resolves.toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('finds no parent when parent_id points at a removed profile', async () => {
    delete profiles[PARENT];
    await expect(sendParentCopy(reminder(), send)).resolves.toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['empty string', ''],
    ['null', null],
  ])('copies nobody when parent_id is %s (link removed)', async (_label, parentId) => {
    profiles[STUDENT] = { full_name: 'Emma', parent_id: parentId };
    await expect(sendParentCopy(reminder(), send)).resolves.toBeNull();
    expect(lookups).toEqual([STUDENT]);
  });

  it.each([null, undefined])('treats is_parent %p as not a parent', async (isParent) => {
    profiles[PARENT] = { id: PARENT, full_name: 'Anna', is_parent: isParent };
    await expect(sendParentCopy(reminder(), send)).resolves.toBeNull();
  });

  it('does not look anything up for a type that is never copied', async () => {
    await sendParentCopy(reminder({ type: 'assignment_created' }), send);
    expect(lookups).toEqual([]);
  });

  it('does not look anything up for a copy that is already a copy', async () => {
    await sendParentCopy(reminder({ isGuardianCopy: true }), send);
    expect(lookups).toEqual([]);
  });

  it('copies a parent who is also a student to the parent profile only once', async () => {
    profiles[PARENT] = { id: PARENT, full_name: 'Anna', is_parent: true, is_student: true };
    await sendParentCopy(reminder(), send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].recipientUserId).toBe(PARENT);
  });
});

describe('sendParentCopy — what is sent', () => {
  it('names the child from the template, even when the template name is empty', async () => {
    await sendParentCopy(reminder({ templateData: { studentName: '' } }), send);
    expect(send.mock.calls[0][0].templateData.guardianFor).toBe('');
  });

  it('greets the parent by the child name when the parent has no name', async () => {
    profiles[PARENT] = { id: PARENT, full_name: null, is_parent: true };
    await sendParentCopy(reminder(), send);
    expect(send.mock.calls[0][0].templateData).toMatchObject({
      studentName: 'Emma',
      guardianFor: 'Emma',
    });
  });

  it('uses an empty child name when neither template nor profile has one', async () => {
    profiles[STUDENT] = { full_name: null, parent_id: PARENT };
    profiles[PARENT] = { id: PARENT, full_name: null, is_parent: true };
    await sendParentCopy(reminder({ templateData: {} }), send);
    expect(send.mock.calls[0][0].templateData).toMatchObject({ studentName: '', guardianFor: '' });
  });

  it('keeps Polish letters, emoji and HTML characters in names untouched (escaping is the template job)', async () => {
    profiles[PARENT] = { id: PARENT, full_name: 'Żaneta <b>Łoś</b> 🎸', is_parent: true };
    await sendParentCopy(reminder(), send);
    expect(send.mock.calls[0][0].templateData.studentName).toBe('Żaneta <b>Łoś</b> 🎸');
  });

  it('passes priority, entity and alwaysInApp through to the copy', async () => {
    await sendParentCopy(reminder({ priority: 3, alwaysInApp: true }), send);
    expect(send.mock.calls[0][0]).toMatchObject({
      priority: 3,
      alwaysInApp: true,
      entityType: 'lesson',
      entityId: 'lesson-1',
    });
  });

  it('does not change the params it was given', async () => {
    const params = reminder();
    const snapshot = JSON.parse(JSON.stringify(params));
    await sendParentCopy(params, send);
    expect(params).toEqual(snapshot);
    expect(params.isGuardianCopy).toBeUndefined();
  });

  it('returns exactly what the send function returned, failure included', async () => {
    send.mockResolvedValue({ success: false, error: 'rate limited' });
    await expect(sendParentCopy(reminder(), send)).resolves.toEqual({
      success: false,
      error: 'rate limited',
    });
  });
});

describe('sendParentCopy — dependency failures', () => {
  it('returns the safe failure when the database lookup throws', async () => {
    adminThrows = true;
    await expect(sendParentCopy(reminder(), send)).resolves.toEqual({
      success: false,
      error: 'Parent copy failed',
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('logs only the type, entity and error, never the template data or recipient', async () => {
    const address = 'parent.private@example.com';
    send.mockRejectedValue(new Error('smtp down'));
    await sendParentCopy(reminder({ templateData: { studentName: 'Emma', email: address } }), send);
    expect(mockLogError).toHaveBeenCalledTimes(1);
    const [, context] = mockLogError.mock.calls[0];
    expect(Object.keys(context).sort()).toEqual(['entity_id', 'error', 'notification_type']);
    expect(JSON.stringify(context)).not.toContain(address);
  });
});

describe('combineWithParentCopy — edge cases', () => {
  const noAddress = { success: false, errorCode: 'no_email_address' as const };

  it('keeps the student failure when there was no parent copy', () => {
    expect(combineWithParentCopy(noAddress, null)).toBe(noAddress);
  });

  it('keeps the student failure when the parent copy failed too', () => {
    expect(combineWithParentCopy(noAddress, { success: false, error: 'x' })).toBe(noAddress);
  });

  it('keeps an SMTP failure of the student even when the parent was reached', () => {
    const smtp = { success: false, error: 'smtp down' };
    expect(combineWithParentCopy(smtp, { success: true, logId: 'p' })).toBe(smtp);
  });

  it('turns a no-address failure into the parent success, keeping the parent log id', () => {
    expect(combineWithParentCopy(noAddress, { success: true, logId: 'log-p' })).toEqual({
      success: true,
      logId: 'log-p',
    });
  });

  it('keeps a skipped parent result as success (the parent preference said no mail)', () => {
    expect(combineWithParentCopy(noAddress, { success: true, skipped: true })).toMatchObject({
      success: true,
      skipped: true,
    });
  });

  it('does not change either input', () => {
    const parent = { success: true, logId: 'p' };
    const student = { ...noAddress };
    combineWithParentCopy(student, parent);
    expect(student).toEqual(noAddress);
    expect(parent).toEqual({ success: true, logId: 'p' });
  });
});

describe('guardianInAppContent — edge cases', () => {
  const body = (type: NotificationType, data: Record<string, unknown>) =>
    guardianInAppContent(type, data).body;

  it.each([
    ['missing', {}],
    ['empty', { guardianFor: '' }],
  ])('falls back to "Your child" when guardianFor is %s', (_label, data) => {
    expect(body('lesson_cancelled', data)).toContain('Your child');
  });

  it.each([
    ['lesson_reminder_24h', 'has a lesson at the scheduled time'],
    ['lesson_cancelled', "'s lesson on the scheduled date has been cancelled"],
    ['lesson_rescheduled', "'s lesson has been moved to a new time"],
  ] as const)('%s without date or time data still reads sensibly', (type, fragment) => {
    expect(body(type, { guardianFor: 'Emma' })).toContain(fragment);
  });

  it('says "Recap" when the teacher left no summary, and a Polish message when there is one', () => {
    expect(body('lesson_recap', { guardianFor: 'Emma', summary: '' })).toBe(
      "Recap from Emma's lesson"
    );
    expect(body('lesson_recap', { guardianFor: 'Emma', summary: 'Dobra lekcja' })).toBe(
      'Wiadomość od nauczyciela po lekcji: Emma'
    );
  });

  it('always links to the family dashboard, whatever the type', () => {
    const types: NotificationType[] = [
      'lesson_reminder_24h',
      'lesson_recap',
      'lesson_cancelled',
      'lesson_rescheduled',
      'assignment_created',
    ];
    for (const type of types) {
      expect(guardianInAppContent(type, { guardianFor: 'Emma' }).actionUrl).toBe('/dashboard');
    }
  });

  it('keeps the default body for a type with no parent wording', () => {
    expect(body('assignment_created', { guardianFor: 'Emma' })).not.toContain('Emma');
  });

  it('keeps child names with Polish letters, emoji and markup as plain text', () => {
    expect(
      body('lesson_cancelled', { guardianFor: 'Łukasz <i>🎸</i>', lessonDate: '1 stycznia' })
    ).toBe("Łukasz <i>🎸</i>'s lesson on 1 stycznia has been cancelled");
  });

  it('does not change the data it was given', () => {
    const data = { guardianFor: 'Emma', lessonTime: '17:00' };
    guardianInAppContent('lesson_reminder_24h', data);
    expect(data).toEqual({ guardianFor: 'Emma', lessonTime: '17:00' });
  });
});
