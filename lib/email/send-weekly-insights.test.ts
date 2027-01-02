/**
 * @jest-environment node
 *
 * One mail per teacher the job found. Whom it finds, and whose numbers each mail
 * holds: send-weekly-insights.rls.test.ts.
 */
import { sendWeeklyInsights } from './send-weekly-insights';
import { logger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';
import { getWeeklyInsightsData } from '@/lib/services/weekly-insights';

const mockSendMail = jest.fn();

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: (options: unknown) => mockSendMail(options) },
  MAIL_FROM: 'Strummy <test@strummy.online>',
  MAIL_REPLY_TO: 'admin@example.com',
}));

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));

// The cookie-session client must not be used: cron has no session.
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => {
    throw new Error('sendWeeklyInsights must not use the cookie-session client');
  }),
}));

jest.mock('@/lib/services/weekly-insights', () => ({
  getLastWeekDateRange: () => ({
    start: new Date('2026-11-16T00:00:00Z'),
    end: new Date('2026-11-22T23:59:59Z'),
  }),
  getWeeklyInsightsData: jest.fn(async (_client: unknown, teacherId: string) => ({ teacherId })),
}));

jest.mock('@/lib/email/templates/weekly-insights', () => ({
  generateWeeklyInsightsHtml: ({ teacherId }: { teacherId: string }) => `insights of ${teacherId}`,
}));

jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

type Teacher = { id: string; email: string | null; is_shadow: boolean };

/** What the job's one read of teachers answers. */
function mockRead(answer: { data: Teacher[] | null; error: { message: string } | null }) {
  const query = {
    select: () => query,
    or: () => query,
    eq: () => query,
    then: (resolve: (v: unknown) => void) => resolve(answer),
  };
  (createAdminClient as jest.Mock).mockReturnValue({ from: () => query });
}

/** The job finds these teachers. */
const mockTeachers = (teachers: Teacher[]) => mockRead({ data: teachers, error: null });

const ONE = { id: 't1', email: 't1@x.test', is_shadow: false };
const TWO = { id: 't2', email: 't2@x.test', is_shadow: false };

const sent = () => mockSendMail.mock.calls.map(([{ to, html }]) => [to, html]);

describe('sendWeeklyInsights', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSendMail.mockResolvedValue({ messageId: 'm1' });
  });

  it('sends each teacher one email, with their own data', async () => {
    mockTeachers([ONE, TWO]);

    const result = await sendWeeklyInsights();

    expect(sent()).toEqual([
      ['t1@x.test', 'insights of t1'],
      ['t2@x.test', 'insights of t2'],
    ]);
    expect(result).toEqual({ success: true, emailsSent: 2, errors: undefined });
  });

  it('skips a teacher without an email address', async () => {
    mockTeachers([{ ...ONE, email: null }, TWO]);

    const result = await sendWeeklyInsights();

    expect(getWeeklyInsightsData).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual([['t2@x.test', 'insights of t2']]);
    expect(result.emailsSent).toBe(1);
  });

  // A mail server repeats the recipient in its refusal.
  it.each([
    ['550 5.1.1 <t1@x.test>: mailbox unavailable', '550 5.1.1 <[address]>: mailbox unavailable'],
    ['550 t1@x.test: no such user, t1@x.test.', '550 [address]: no such user, [address].'],
  ])('goes on after a failed send, without the address: %s', async (refusal, told) => {
    mockTeachers([ONE, TWO]);
    mockSendMail.mockRejectedValueOnce(new Error(refusal));

    const result = await sendWeeklyInsights();

    expect(sent().map(([to]) => to)).toEqual(['t1@x.test', 't2@x.test']);
    expect(result).toEqual({ success: false, emailsSent: 1, errors: [`t1: ${told}`] });
    expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain('t1@x.test');
  });

  it('sends nothing and succeeds when there is no teacher', async () => {
    mockTeachers([]);

    expect(await sendWeeklyInsights()).toEqual({ success: true, emailsSent: 0 });
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it('a failed read of the teachers is a failed job, not an empty one', async () => {
    mockRead({ data: null, error: { message: 'timeout' } });

    expect(await sendWeeklyInsights()).toEqual({
      success: false,
      emailsSent: 0,
      errors: ['timeout'],
    });
  });

  it('a crash before the first mail is a failed job', async () => {
    (createAdminClient as jest.Mock).mockImplementation(() => {
      throw new Error('no service key');
    });

    expect(await sendWeeklyInsights()).toEqual({
      success: false,
      emailsSent: 0,
      errors: ['no service key'],
    });
  });
});
