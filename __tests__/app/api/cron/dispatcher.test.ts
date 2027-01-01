/**
 * Regression tests for GET /api/cron/dispatcher (item #20 in
 * tasks/critical-path-tests.md: "assert it dispatches to expected sub-jobs").
 *
 * The dispatcher is the single Vercel Cron entry point (Hobby plan allows
 * only one cron definition) that fans out to every sub-job in parallel via
 * Promise.allSettled. It imports some jobs as route GET handlers
 * (drive-video-scan, lesson-reminders, assignment-due-reminders,
 * assignment-overdue-check, weekly-digest) and others as plain service
 * functions. All of those are mocked here so the test only verifies the
 * dispatcher's own fan-out/aggregation logic, not the sub-jobs' internals
 * (which are covered by their own dedicated test files).
 */

import { NextRequest } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { GET } from '@/app/api/cron/dispatcher/route';

jest.mock('next/server', () => {
  class MockNextResponse {
    body: unknown;
    status: number;
    constructor(body: unknown, init?: { status?: number }) {
      this.body = body;
      this.status = init?.status ?? 200;
    }
    async json() {
      return this.body;
    }
    static json(data: unknown, init?: { status?: number }) {
      return { status: init?.status ?? 200, json: async () => data };
    }
  }
  class MockNextRequest {
    url: string;
    headers: Headers;
    constructor(url: string, init?: { headers?: HeadersInit }) {
      this.url = url;
      this.headers = new Headers(init?.headers);
    }
  }
  return { NextResponse: MockNextResponse, NextRequest: MockNextRequest };
});

// The dispatcher check-ins to a Sentry cron monitor. That monitor is the only
// thing that can detect the cron NOT RUNNING at all — a failure mode with no
// exception to capture, and therefore previously invisible.
jest.mock('@sentry/nextjs', () => ({
  captureCheckIn: jest.fn(() => 'check-in-id'),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
}));

// --- Route-handler jobs (imported by the dispatcher as `GET as run<X>`) ---
// Each factory inlines its own response literal (rather than sharing one
// module-scope const) because jest.mock() factories are hoisted above all
// other statements in the file, including const declarations — a shared
// reference would throw "Cannot access before initialization".
jest.mock('@/app/api/cron/drive-video-scan/route', () => ({
  GET: jest.fn().mockResolvedValue({ json: async () => ({ success: true }) }),
}));
jest.mock('@/app/api/cron/lesson-reminders/route', () => ({
  GET: jest.fn().mockResolvedValue({ json: async () => ({ success: true }) }),
}));
jest.mock('@/app/api/cron/assignment-due-reminders/route', () => ({
  GET: jest.fn().mockResolvedValue({ json: async () => ({ success: true }) }),
}));
jest.mock('@/app/api/cron/assignment-overdue-check/route', () => ({
  GET: jest.fn().mockResolvedValue({ json: async () => ({ success: true }) }),
}));
jest.mock('@/app/api/cron/weekly-digest/route', () => ({
  GET: jest.fn().mockResolvedValue({ json: async () => ({ success: true }) }),
}));
jest.mock('@/app/api/cron/cleanup-auth-events/route', () => ({
  GET: jest.fn().mockResolvedValue({ json: async () => ({ success: true }) }),
}));
jest.mock('@/app/api/cron/prune-system-logs/route', () => ({
  GET: jest.fn().mockResolvedValue({ json: async () => ({ success: true }) }),
}));

// --- Service-function jobs ---
jest.mock('@/lib/email/send-admin-report', () => ({
  sendAdminSongReport: jest.fn(),
}));
jest.mock('@/lib/cron/deletion-request-reminder', () => ({
  sendDeletionRequestReminder: jest.fn(),
}));
jest.mock('@/lib/email/send-weekly-insights', () => ({
  sendWeeklyInsights: jest.fn(),
}));
jest.mock('@/lib/services/student-activity-service', () => ({
  updateStudentActivityStatus: jest.fn(),
}));
jest.mock('@/lib/services/calendar-sync-service', () => ({
  syncAllTeacherCalendars: jest.fn(),
}));
jest.mock('@/lib/services/webhook-renewal', () => ({
  renewExpiringWebhooks: jest.fn(),
  cleanupExpiredWebhooks: jest.fn(),
}));
jest.mock('@/lib/services/notification-queue-processor', () => ({
  processQueuedNotifications: jest.fn(),
  retryFailedNotifications: jest.fn(),
}));
// The queue job drains under a database lease (lib/notifications/queue-drain.ts);
// here the lease is always free.
jest.mock('@/lib/notifications/queue-drain', () => {
  const actual = jest.requireActual('@/lib/notifications/queue-drain');
  const freeLease = { rpc: async () => ({ data: true, error: null }) };
  return {
    ...actual,
    drainNotificationQueue: (batchSize?: number) =>
      actual.drainNotificationQueue(batchSize, freeLease),
  };
});
jest.mock('@/lib/auth/rate-limiter', () => ({
  cleanupExpiredAuthEntries: jest.fn(),
}));
jest.mock('@/lib/cron/audit-partitions', () => ({
  ensureAuditPartitions: jest.fn(),
}));
jest.mock('@/lib/services/billing/invoice-reconcile', () => ({
  runBillingInvoicesJob: jest.fn(),
}));
jest.mock('@/lib/services/billing/package-expiry', () => ({ runPackageExpiryJob: jest.fn() }));
jest.mock('@/lib/services/notification-monitoring', () => ({
  checkFailureRate: jest.fn(),
  checkBounceRate: jest.fn(),
  checkQueueBacklog: jest.fn(),
  sendDailyAdminSummary: jest.fn(),
}));

// Once-per-window mail guard (lib/cron/once-per-window.ts) — pass-through here;
// its database behaviour is covered in lib/cron/once-per-window.rls.test.ts.
jest.mock('@/lib/cron/once-per-window', () => ({
  ...jest.requireActual('@/lib/cron/once-per-window'),
  runOncePerWindow: jest.fn(async ({ send }: { send: () => Promise<unknown> }) => ({
    skipped: false,
    result: await send(),
  })),
}));

// cron_runs history and lock (lib/cron/cron-runs.ts) — its database behaviour is
// covered on the real dev stack in lib/cron/cron-runs.rls.test.ts.
jest.mock('@/lib/cron/cron-runs', () => ({
  ...jest.requireActual('@/lib/cron/cron-runs'),
  beginCronRun: jest.fn(),
  finishCronRun: jest.fn(),
}));

import { GET as runDriveVideoScan } from '@/app/api/cron/drive-video-scan/route';
import { GET as runLessonReminders } from '@/app/api/cron/lesson-reminders/route';
import { GET as runAssignmentDueReminders } from '@/app/api/cron/assignment-due-reminders/route';
import { GET as runAssignmentOverdueCheck } from '@/app/api/cron/assignment-overdue-check/route';
import { GET as runWeeklyDigest } from '@/app/api/cron/weekly-digest/route';
import { GET as runCleanupAuthEvents } from '@/app/api/cron/cleanup-auth-events/route';
import { GET as runPruneSystemLogs } from '@/app/api/cron/prune-system-logs/route';
import { sendAdminSongReport } from '@/lib/email/send-admin-report';
import { sendDeletionRequestReminder } from '@/lib/cron/deletion-request-reminder';
import { sendWeeklyInsights } from '@/lib/email/send-weekly-insights';
import { updateStudentActivityStatus } from '@/lib/services/student-activity-service';
import { syncAllTeacherCalendars } from '@/lib/services/calendar-sync-service';
import { renewExpiringWebhooks, cleanupExpiredWebhooks } from '@/lib/services/webhook-renewal';
import {
  processQueuedNotifications,
  retryFailedNotifications,
} from '@/lib/services/notification-queue-processor';
import { cleanupExpiredAuthEntries } from '@/lib/auth/rate-limiter';
import { ensureAuditPartitions } from '@/lib/cron/audit-partitions';
import { beginCronRun, finishCronRun } from '@/lib/cron/cron-runs';
import {
  checkFailureRate,
  checkBounceRate,
  checkQueueBacklog,
  sendDailyAdminSummary,
} from '@/lib/services/notification-monitoring';

const CRON_SECRET = 'test-cron-secret';

function makeRequest(): Request {
  return new NextRequest('http://localhost/api/cron/dispatcher', {
    headers: { authorization: `Bearer ${CRON_SECRET}` },
  });
}

/**
 * All job mocks resolved to a "success" shape, reused per test.
 *
 * The route-handler mocks must be re-stubbed here, not just in their
 * jest.mock() factories: `clearAllMocks()` clears call history but keeps
 * implementations, so a test that stubs one to fail would leak into the next.
 */
function resolveAllJobsSuccessfully() {
  const ok = { json: async () => ({ success: true }) };
  (runDriveVideoScan as jest.Mock).mockResolvedValue(ok);
  (runLessonReminders as jest.Mock).mockResolvedValue(ok);
  (runAssignmentDueReminders as jest.Mock).mockResolvedValue(ok);
  (runAssignmentOverdueCheck as jest.Mock).mockResolvedValue(ok);
  (runWeeklyDigest as jest.Mock).mockResolvedValue(ok);
  (runCleanupAuthEvents as jest.Mock).mockResolvedValue(ok);
  (runPruneSystemLogs as jest.Mock).mockResolvedValue(ok);

  (sendAdminSongReport as jest.Mock).mockResolvedValue({ success: true });
  (sendDeletionRequestReminder as jest.Mock).mockResolvedValue({ success: true, mailed: false });
  (sendWeeklyInsights as jest.Mock).mockResolvedValue({ success: true, emailsSent: 1 });
  (updateStudentActivityStatus as jest.Mock).mockResolvedValue({ processed: 0, failed: 0 });
  (syncAllTeacherCalendars as jest.Mock).mockResolvedValue({ teachersSynced: 0, errors: [] });
  (renewExpiringWebhooks as jest.Mock).mockResolvedValue({ totalChecked: 0, failed: 0 });
  (cleanupExpiredWebhooks as jest.Mock).mockResolvedValue(0);
  (processQueuedNotifications as jest.Mock).mockResolvedValue({ processed: 0, failed: 0 });
  (retryFailedNotifications as jest.Mock).mockResolvedValue({
    retried: 0,
    failed: 0,
    deadLettered: 0,
  });
  (cleanupExpiredAuthEntries as jest.Mock).mockResolvedValue(undefined);
  (ensureAuditPartitions as jest.Mock).mockResolvedValue({ monthsAhead: 6 });
  (checkFailureRate as jest.Mock).mockResolvedValue(undefined);
  (checkBounceRate as jest.Mock).mockResolvedValue(undefined);
  (checkQueueBacklog as jest.Mock).mockResolvedValue(undefined);
  (sendDailyAdminSummary as jest.Mock).mockResolvedValue(undefined);
  let n = 0;
  (beginCronRun as jest.Mock).mockImplementation(async () => ({
    acquired: true,
    runId: `run-${++n}`,
    startedAt: Date.now(),
  }));
  (finishCronRun as jest.Mock).mockResolvedValue(undefined);
}

describe('GET /api/cron/dispatcher', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, CRON_SECRET };
    resolveAllJobsSuccessfully();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('returns 401 without a valid cron secret', async () => {
    const res = await GET(new NextRequest('http://localhost/api/cron/dispatcher'));
    expect(res.status).toBe(401);
  });

  it('dispatches to every daily sub-job exactly once (non-Sunday/Monday)', async () => {
    // Tuesday — neither the weekly-digest (Sunday) nor weekly-insights (Monday) job should run
    jest.useFakeTimers().setSystemTime(new Date('2026-07-21T06:00:00Z'));

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.summary.total).toBe(15);
    expect(body.summary.succeeded).toBe(15);
    expect(body.summary.failed).toBe(0);

    const jobNames = body.jobs.map((j: { name: string }) => j.name);
    expect(jobNames).toEqual(
      expect.arrayContaining([
        'daily-report',
        'lesson-reminders',
        'assignment-due-reminders',
        'assignment-overdue-check',
        'drive-video-scan',
        'sync-calendars-and-update-status',
        'renew-webhooks',
        'process-notification-queue',
        'cleanup-auth-events',
        'prune-system-logs',
        'ensure-audit-partitions',
        'billing-invoices',
        'billing-package-expiry',
        'deletion-request-reminder',
        'admin-monitoring',
      ])
    );
    expect(jobNames).not.toContain('weekly-digest');
    expect(jobNames).not.toContain('weekly-insights');

    expect(sendAdminSongReport).toHaveBeenCalledTimes(1);
    expect(sendDeletionRequestReminder).toHaveBeenCalledTimes(1);
    expect(runLessonReminders).toHaveBeenCalledTimes(1);
    expect(runAssignmentDueReminders).toHaveBeenCalledTimes(1);
    expect(runAssignmentOverdueCheck).toHaveBeenCalledTimes(1);
    expect(runDriveVideoScan).toHaveBeenCalledTimes(1);
    expect(syncAllTeacherCalendars).toHaveBeenCalledTimes(1);
    expect(updateStudentActivityStatus).toHaveBeenCalledTimes(1);
    expect(renewExpiringWebhooks).toHaveBeenCalledTimes(1);
    expect(cleanupExpiredWebhooks).toHaveBeenCalledTimes(1);
    expect(processQueuedNotifications).toHaveBeenCalledTimes(1);
    expect(retryFailedNotifications).toHaveBeenCalledTimes(1);
    expect(cleanupExpiredAuthEntries).toHaveBeenCalledTimes(1);
    expect(runCleanupAuthEvents).toHaveBeenCalledTimes(1);
    expect(runPruneSystemLogs).toHaveBeenCalledTimes(1);
    expect(ensureAuditPartitions).toHaveBeenCalledTimes(1);
    expect(checkFailureRate).toHaveBeenCalledTimes(1);
    expect(checkBounceRate).toHaveBeenCalledTimes(1);
    expect(checkQueueBacklog).toHaveBeenCalledTimes(1);
    expect(sendDailyAdminSummary).toHaveBeenCalledTimes(1);
    expect(runWeeklyDigest).not.toHaveBeenCalled();
    expect(sendWeeklyInsights).not.toHaveBeenCalled();
  });

  it('processes the notification queue only after every producer job has settled', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-07-21T06:00:00Z'));

    // The reminders job enqueues late; the queue must still see its rows.
    let remindersDone = false;
    (runLessonReminders as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => {
            remindersDone = true;
            resolve({ json: async () => ({ success: true, queued: 1 }) });
          }, 50)
        )
    );
    let queueSawRemindersDone = false;
    (processQueuedNotifications as jest.Mock).mockImplementation(async () => {
      queueSawRemindersDone = remindersDone;
      return { processed: 1, failed: 0 };
    });

    const pending = GET(makeRequest());
    await jest.advanceTimersByTimeAsync(100);
    const body = await (await pending).json();

    expect(body.success).toBe(true);
    expect(queueSawRemindersDone).toBe(true);
    expect(body.jobs.at(-1).name).toBe('process-notification-queue');
  });

  it('additionally dispatches the weekly-digest job on Sundays', async () => {
    // 2026-07-19 is a Sunday (UTC)
    jest.useFakeTimers().setSystemTime(new Date('2026-07-19T06:00:00Z'));

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.summary.total).toBe(16);
    expect(body.jobs.map((j: { name: string }) => j.name)).toContain('weekly-digest');
    expect(runWeeklyDigest).toHaveBeenCalledTimes(1);
    expect(sendWeeklyInsights).not.toHaveBeenCalled();
  });

  it('additionally dispatches the weekly-insights job on Mondays', async () => {
    // 2026-07-20 is a Monday (UTC)
    jest.useFakeTimers().setSystemTime(new Date('2026-07-20T06:00:00Z'));

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.summary.total).toBe(16);
    expect(body.jobs.map((j: { name: string }) => j.name)).toContain('weekly-insights');
    expect(sendWeeklyInsights).toHaveBeenCalledTimes(1);
    expect(runWeeklyDigest).not.toHaveBeenCalled();
  });

  it('marks a single failed sub-job as errored without blocking the others', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-07-21T06:00:00Z'));
    (syncAllTeacherCalendars as jest.Mock).mockRejectedValue(new Error('calendar API down'));

    const res = await GET(makeRequest());
    const body = await res.json();

    // 500, not 200: the dispatcher is the fleet's single status signal, so an
    // always-200 answer makes a broken run indistinguishable from a healthy one
    // to any external prober. Individual /api/cron/* routes still return
    // 200-with-error-payload.
    expect(res.status).toBe(500);
    expect(body.success).toBe(false);
    expect(body.summary.failed).toBe(1);
    expect(body.summary.succeeded).toBe(14);

    const failedJob = body.jobs.find(
      (j: { name: string }) => j.name === 'sync-calendars-and-update-status'
    );
    expect(failedJob.status).toBe('error');
    // Fixed text: what was thrown goes to the log, not into the response.
    expect(failedJob.error).toBe('calendar sync failed');
    expect(updateStudentActivityStatus).toHaveBeenCalledTimes(1);

    // Independent jobs still ran despite the failure
    expect(sendAdminSongReport).toHaveBeenCalledTimes(1);
    expect(checkFailureRate).toHaveBeenCalledTimes(1);
  });

  it('counts a failed daily-report send (success: false) as a failed job, status 500', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-07-21T06:00:00Z'));
    (sendAdminSongReport as jest.Mock).mockResolvedValue({ success: false, error: 'SMTP down' });

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.summary.failed).toBe(1);
    const failedJob = body.jobs.find((j: { name: string }) => j.name === 'daily-report');
    expect(failedJob.status).toBe('error');
    expect(failedJob.error).toBe('SMTP down');
  });

  // Cron routes return 200-with-error-payload rather than 500, so a job that
  // fails without throwing used to be aggregated as a success and logged nowhere.
  it('counts a { success: false } body as a failed job', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-07-21T06:00:00Z'));
    (runLessonReminders as jest.Mock).mockResolvedValue({
      json: async () => ({ success: false, error: 'SMTP refused connection' }),
    });

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(body.success).toBe(false);
    expect(body.summary.failed).toBe(1);

    const failedJob = body.jobs.find((j: { name: string }) => j.name === 'lesson-reminders');
    expect(failedJob.status).toBe('error');
    expect(failedJob.error).toBe('SMTP refused connection');
  });

  it('does not count a deliberate { skipped: true } no-op as a failure', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-07-21T06:00:00Z'));
    (runCleanupAuthEvents as jest.Mock).mockResolvedValue({
      json: async () => ({ success: true, skipped: true, reason: 'table not available' }),
    });

    const res = await GET(makeRequest());
    const body = await res.json();

    expect(body.success).toBe(true);
    expect(body.summary.failed).toBe(0);
  });

  // --- Sentry cron monitor check-ins ---
  //
  // These cover the one failure mode nothing else can see: the dispatcher not
  // running. A job that throws produces an exception Sentry captures; a cron
  // that never fires produces nothing, so the only detector is a check-in that
  // fails to arrive. Sentry alerts on the absence.
  describe('cron monitor check-ins', () => {
    it('opens an in_progress check-in and closes it ok on a clean run', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-07-21T06:00:00Z'));

      await GET(makeRequest());

      expect(Sentry.captureCheckIn).toHaveBeenCalledTimes(2);

      const [open, openConfig] = (Sentry.captureCheckIn as jest.Mock).mock.calls[0];
      expect(open).toEqual({ monitorSlug: 'cron-dispatcher', status: 'in_progress' });
      // The upserted schedule must match vercel.json, or Sentry computes the
      // "missed" window from the wrong cadence and either never alerts or
      // alerts every day.
      expect(openConfig.schedule).toEqual({ type: 'crontab', value: '0 6 * * *' });
      expect(openConfig.timezone).toBe('Etc/UTC');

      const [close] = (Sentry.captureCheckIn as jest.Mock).mock.calls[1];
      expect(close).toEqual({
        checkInId: 'check-in-id',
        monitorSlug: 'cron-dispatcher',
        status: 'ok',
      });
    });

    it('closes the check-in as error when any sub-job failed', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-07-21T06:00:00Z'));
      (syncAllTeacherCalendars as jest.Mock).mockRejectedValue(new Error('calendar API down'));

      await GET(makeRequest());

      const [close] = (Sentry.captureCheckIn as jest.Mock).mock.calls[1];
      expect(close.status).toBe('error');
      expect(close.checkInId).toBe('check-in-id');
    });

    it('does not check in when the cron secret is invalid', async () => {
      // An unauthenticated caller must not be able to record a run. Staying
      // silent lets the missed-check-in alert fire instead of logging a bogus
      // success — otherwise anyone could suppress the alert by hitting the URL.
      await GET(new NextRequest('http://localhost/api/cron/dispatcher'));

      expect(Sentry.captureCheckIn).not.toHaveBeenCalled();
    });
  });
  describe('cron_runs lock and history', () => {
    it('skips the whole run while another dispatcher run holds the lock', async () => {
      (beginCronRun as jest.Mock).mockResolvedValueOnce({
        acquired: false,
        runId: null,
        startedAt: Date.now(),
      });

      const res = await GET(makeRequest());
      const body = await res.json();

      expect(res.status).toBe(200);
      expect(body).toMatchObject({ success: true, skipped: true });
      expect(sendAdminSongReport).not.toHaveBeenCalled();
      expect(processQueuedNotifications).not.toHaveBeenCalled();
      expect(Sentry.captureCheckIn).not.toHaveBeenCalled();
    });

    it('records every job under the dispatcher run and closes the run with counts', async () => {
      (sendAdminSongReport as jest.Mock).mockRejectedValueOnce(new Error('smtp down'));

      await GET(makeRequest());

      const calls = (beginCronRun as jest.Mock).mock.calls.map((c) => c[0]);
      expect(calls[0]).toMatchObject({ job: 'dispatcher' });
      expect(calls[0].windowKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const children = calls.slice(1);
      expect(children.map((c) => c.job)).toEqual(
        expect.arrayContaining(['daily-report', 'process-notification-queue'])
      );
      expect(children.every((c) => c.parentRunId === 'run-1')).toBe(true);

      const finishes = (finishCronRun as jest.Mock).mock.calls.map((c) => c[0]);
      const dispatcherFinish = finishes.find((f) => f.runId === 'run-1');
      expect(dispatcherFinish).toMatchObject({
        status: 'error',
        result: expect.objectContaining({ failed: 1 }),
        error: 'daily-report',
      });
      expect(finishes.filter((f) => f.status === 'error')).toHaveLength(2);
    });

    it('still runs every job, unrecorded, when the history table is unreachable', async () => {
      (beginCronRun as jest.Mock).mockRejectedValue(new Error('db down'));

      const res = await GET(makeRequest());
      const body = await res.json();

      expect(body.success).toBe(true);
      expect(sendAdminSongReport).toHaveBeenCalled();
      expect(processQueuedNotifications).toHaveBeenCalled();
      expect(finishCronRun).not.toHaveBeenCalled();
    });
  });
});
