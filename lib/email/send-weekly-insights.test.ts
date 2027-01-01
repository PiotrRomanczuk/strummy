/**
 * @jest-environment node
 *
 * One mail per teacher the job found. Whom it finds, and whose numbers each mail
 * holds: send-weekly-insights.rls.test.ts.
 */
import { sendWeeklyInsights } from './send-weekly-insights';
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

/** The job finds these teachers. */
function mockTeachers(teachers: Array<{ id: string; email: string | null; is_shadow: boolean }>) {
  const query = {
    select: () => query,
    or: () => query,
    eq: () => query,
    then: (resolve: (v: unknown) => void) => resolve({ data: teachers, error: null }),
  };
  (createAdminClient as jest.Mock).mockReturnValue({ from: () => query });
}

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
});
