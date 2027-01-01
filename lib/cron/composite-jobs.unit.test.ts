/**
 * @jest-environment node
 *
 * A dispatcher job of several steps runs them all and is a failure when any
 * part was left undone, so that `cron_runs` shows it.
 */

import {
  monitorNotifications,
  renewAndCleanWebhooks,
  syncCalendarsAndUpdateStatus,
} from './composite-jobs';
import { sendDailyAdminSummaryOnce } from './owner-mails';
import {
  checkBounceRate,
  checkFailureRate,
  checkQueueBacklog,
} from '@/lib/services/notification-monitoring';
import { reportedFailure } from './run-job';
import { syncAllTeacherCalendars } from '@/lib/services/calendar-sync-service';
import { updateStudentActivityStatus } from '@/lib/services/student-activity-service';
import { cleanupExpiredWebhooks, renewExpiringWebhooks } from '@/lib/services/webhook-renewal';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn() }),
}));
jest.mock('@/lib/services/calendar-sync-service', () => ({ syncAllTeacherCalendars: jest.fn() }));
jest.mock('@/lib/services/student-activity-service', () => ({
  updateStudentActivityStatus: jest.fn(),
}));
jest.mock('@/lib/services/webhook-renewal', () => ({
  renewExpiringWebhooks: jest.fn(),
  cleanupExpiredWebhooks: jest.fn(),
}));

jest.mock('@/lib/services/notification-monitoring', () => ({
  checkFailureRate: jest.fn(),
  checkBounceRate: jest.fn(),
  checkQueueBacklog: jest.fn(),
}));
jest.mock('./owner-mails', () => ({ sendDailyAdminSummaryOnce: jest.fn() }));

const sync = jest.mocked(syncAllTeacherCalendars);
const status = jest.mocked(updateStudentActivityStatus);
const renew = jest.mocked(renewExpiringWebhooks);
const cleanup = jest.mocked(cleanupExpiredWebhooks);

const synced = { teachersSynced: 1, lessonsImported: 0, lessonsSkipped: 0, errors: [] };
const statusDone = {
  processed: 1,
  activatedCount: 0,
  deactivatedCount: 0,
  failed: 0,
  activated: [],
  deactivated: [],
};
const renewed = { totalChecked: 1, renewed: 1, failed: 0, skipped: 0, results: [] };

beforeEach(() => {
  jest.clearAllMocks();
  sync.mockResolvedValue(synced);
  status.mockResolvedValue(statusDone);
  renew.mockResolvedValue(renewed);
  cleanup.mockResolvedValue(0);
});

describe('syncCalendarsAndUpdateStatus', () => {
  it('is a success when every step did its work', async () => {
    expect(reportedFailure(await syncCalendarsAndUpdateStatus())).toBeNull();
  });

  it('reports one teacher whose calendar did not sync', async () => {
    sync.mockResolvedValue({ ...synced, errors: [{ teacherId: 't1', error: 'token' }] });

    expect(reportedFailure(await syncCalendarsAndUpdateStatus())).toBe('1 calendar syncs failed');
  });

  it('still updates the statuses when the calendars cannot be read', async () => {
    sync.mockRejectedValue(new Error('unreadable'));

    const result = await syncCalendarsAndUpdateStatus();

    expect(status).toHaveBeenCalled();
    expect(reportedFailure(result)).toBe('calendar sync failed');
  });

  it('reports status writes that failed', async () => {
    status.mockResolvedValue({ ...statusDone, failed: 2 });

    expect(reportedFailure(await syncCalendarsAndUpdateStatus())).toBe(
      '2 student status updates failed'
    );
  });
});

describe('renewAndCleanWebhooks', () => {
  it('reports a renewal that failed', async () => {
    renew.mockResolvedValue({ ...renewed, renewed: 0, failed: 1 });

    expect(reportedFailure(await renewAndCleanWebhooks())).toBe('1 webhook renewals failed');
  });

  it('still cleans up when the subscriptions cannot be read', async () => {
    renew.mockRejectedValue(new Error('unreadable'));

    const result = await renewAndCleanWebhooks();

    expect(cleanup).toHaveBeenCalled();
    expect(reportedFailure(result)).toBe('webhook renewal failed');
  });
});

describe('monitorNotifications', () => {
  it('runs the other checks and reports the one that could not read', async () => {
    jest.mocked(checkFailureRate).mockRejectedValue(new Error('unreadable'));

    const result = await monitorNotifications();

    expect(checkBounceRate).toHaveBeenCalled();
    expect(checkQueueBacklog).toHaveBeenCalled();
    expect(sendDailyAdminSummaryOnce).toHaveBeenCalled();
    expect(reportedFailure(result)).toBe('failure rate check failed');
  });
});
