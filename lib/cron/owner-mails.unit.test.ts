import {
  sendDailyAdminSummaryOnce,
  sendDailyReportOnce,
  sendDeletionRequestReminderOnce,
  sendWeeklyInsightsOnce,
} from './owner-mails';
import { runOncePerWindow } from '@/lib/cron/once-per-window';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/email/send-admin-report', () => ({ sendAdminSongReport: jest.fn() }));
jest.mock('@/lib/email/send-weekly-insights', () => ({ sendWeeklyInsights: jest.fn() }));
jest.mock('@/lib/services/notification-monitoring', () => ({ sendDailyAdminSummary: jest.fn() }));
jest.mock('@/lib/cron/deletion-request-reminder', () => ({
  sendDeletionRequestReminder: jest.fn(),
}));
jest.mock('@/lib/cron/once-per-window', () => ({
  ...jest.requireActual('@/lib/cron/once-per-window'),
  runOncePerWindow: jest.fn(),
}));

const run = runOncePerWindow as jest.Mock;
const NOW = new Date('2026-12-14T06:00:00Z'); // Monday, ISO week 51

type Call = {
  name: string;
  windowKey: string;
  isSent: (r: never) => boolean;
};
const lastCall = () => run.mock.calls.at(-1)?.[0] as Call;

beforeEach(() => jest.clearAllMocks());

describe('owner mails', () => {
  it('daily report: daily window, sent only on success', () => {
    sendDailyReportOnce(NOW);
    const c = lastCall();
    expect([c.name, c.windowKey]).toEqual(['daily-report', '2026-12-14']);
    expect(c.isSent({ success: true } as never)).toBe(true);
    expect(c.isSent({ success: false } as never)).toBe(false);
  });

  it('admin summary: daily window, always counts as sent', () => {
    sendDailyAdminSummaryOnce(NOW);
    const c = lastCall();
    expect([c.name, c.windowKey]).toEqual(['admin-daily-summary', '2026-12-14']);
    expect(c.isSent(undefined as never)).toBe(true);
  });

  it('deletion request reminder: daily window', () => {
    sendDeletionRequestReminderOnce(NOW);
    const c = lastCall();
    expect([c.name, c.windowKey]).toEqual(['deletion-request-reminder', '2026-12-14']);
    expect(c.isSent({ success: true } as never)).toBe(true);
  });

  it('weekly insights: week window, sent when it succeeded or reached a teacher', () => {
    sendWeeklyInsightsOnce(NOW);
    const c = lastCall();
    expect([c.name, c.windowKey]).toEqual(['weekly-insights', '2026-W51']);
    expect(c.isSent({ success: true, emailsSent: 0 } as never)).toBe(true);
    expect(c.isSent({ success: false, emailsSent: 2 } as never)).toBe(true);
    expect(c.isSent({ success: false, emailsSent: 0 } as never)).toBe(false);
  });
});
