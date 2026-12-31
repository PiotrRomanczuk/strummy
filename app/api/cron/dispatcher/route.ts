/**
 * Cron Dispatcher — Single entry point for all cron jobs.
 *
 * Vercel Hobby allows one cron definition, and no schedule shorter than daily.
 * This dispatcher runs once a day and invokes every job handler internally,
 * checking the day of week for weekly-only jobs.
 *
 * Two phases: the producers (reminders, digests, monitoring…) run in parallel
 * first; the notification-queue processor runs AFTER they have all settled, so
 * what they enqueue is delivered in the same run instead of waiting a day.
 *
 * Schedule: daily 06:00 UTC in `vercel.json` — keep `DISPATCHER_CADENCE_HOURS` and
 * `DISPATCHER_HOUR_UTC` (lib/notifications/reminder-window.ts) in step with it.
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyCronSecret } from '@/lib/auth/cron-auth';
import { openDispatcherCheckIn, closeDispatcherCheckIn } from '@/lib/health/cron-monitor';

// --- Route handlers (inline-logic routes) ---
import { GET as runDriveVideoScan } from '../drive-video-scan/route';
import { GET as runLessonReminders } from '../lesson-reminders/route';
import { GET as runAssignmentDueReminders } from '../assignment-due-reminders/route';
import { GET as runAssignmentOverdueCheck } from '../assignment-overdue-check/route';
import { GET as runWeeklyDigest } from '../weekly-digest/route';
import { GET as runCleanupAuthEvents } from '../cleanup-auth-events/route';
import { GET as runPruneSystemLogs } from '../prune-system-logs/route';

// --- Service functions (simple wrappers / special runtimes) ---
import {
  sendDailyAdminSummaryOnce,
  sendDailyReportOnce,
  sendWeeklyInsightsOnce,
} from '@/lib/cron/owner-mails';
import { ensureAuditPartitions } from '@/lib/cron/audit-partitions';
import { updateStudentActivityStatus } from '@/lib/services/student-activity-service';
import { syncAllTeacherCalendars } from '@/lib/services/calendar-sync-service';
import { renewExpiringWebhooks, cleanupExpiredWebhooks } from '@/lib/services/webhook-renewal';
import { drainNotificationQueue } from '@/lib/notifications/queue-drain';
import { cleanupExpiredAuthEntries } from '@/lib/auth/rate-limiter';
import { runBillingInvoicesJob } from '@/lib/services/billing/invoice-reconcile';
import { runPackageExpiryJob } from '@/lib/services/billing/package-expiry';
import {
  checkFailureRate,
  checkBounceRate,
  checkQueueBacklog,
} from '@/lib/services/notification-monitoring';
import { logger } from '@/lib/logger';
import { dailyWindowKey } from '@/lib/cron/cron-runs';
import {
  beginDispatcherRun,
  countResults,
  finishDispatcherRun,
  runJob,
  settledResults,
  type Job,
} from '@/lib/cron/run-job';

import { outcomeToJobResult } from '@/lib/cron/once-per-window';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Jobs that run on every dispatcher invocation. `authRequest` carries the
 * caller's CRON_SECRET through to sub-routes that verify it themselves.
 */
function buildDailyJobs(authRequest: NextRequest): Job[] {
  return [
    // Daily jobs — always run
    {
      name: 'daily-report',
      fn: async () => outcomeToJobResult(await sendDailyReportOnce()),
    },
    {
      name: 'lesson-reminders',
      fn: () => runLessonReminders(authRequest).then((r) => r.json()),
    },
    {
      name: 'assignment-due-reminders',
      fn: () => runAssignmentDueReminders(authRequest).then((r) => r.json()),
    },
    {
      name: 'assignment-overdue-check',
      fn: () => runAssignmentOverdueCheck(authRequest).then((r) => r.json()),
    },
    {
      name: 'drive-video-scan',
      fn: () => runDriveVideoScan(authRequest).then((r) => r.json()),
    },
    {
      name: 'sync-calendars-and-update-status',
      fn: async () => {
        const sync = await syncAllTeacherCalendars();
        const status = await updateStudentActivityStatus();
        return { sync, status };
      },
    },
    {
      name: 'renew-webhooks',
      fn: async () => {
        const renewal = await renewExpiringWebhooks();
        const cleanup = await cleanupExpiredWebhooks();
        return { renewal, cleanup };
      },
    },
    {
      // GDPR: auth_events holds emails + IPs. This was a direct vercel.json
      // cron until 3d2f1c25 collapsed the schedule into this dispatcher and
      // it was the one job that didn't get carried over — it ran nowhere
      // between then and now. Not the same as cleanupExpiredAuthEntries()
      // below, which prunes in-memory rate-limiter rows.
      name: 'cleanup-auth-events',
      fn: () => runCleanupAuthEvents(authRequest).then((r) => r.json()),
    },
    {
      // Retention for the persisted warn/error stream — previously unbounded.
      name: 'prune-system-logs',
      fn: () => runPruneSystemLogs(authRequest).then((r) => r.json()),
    },
    // audit_log is partitioned by month: create the coming months' partitions.
    { name: 'ensure-audit-partitions', fn: ensureAuditPartitions },
    // inFakt: issue what is missing, record payments the webhook missed.
    { name: 'billing-invoices', fn: runBillingInvoicesJob },
    // Lessons left of a package past its last day leave the balance.
    { name: 'billing-package-expiry', fn: runPackageExpiryJob },
    {
      name: 'admin-monitoring',
      fn: async () => {
        await checkFailureRate();
        await checkBounceRate();
        await checkQueueBacklog();
        // Daily summary runs at 8 AM UTC in the original schedule;
        // since the dispatcher runs at 6 AM, send it here too.
        await sendDailyAdminSummaryOnce();
      },
    },
  ];
}

/** Delivers what the producers enqueued — must run after them (see header). */
const queueJob: Job = {
  name: 'process-notification-queue',
  fn: async () => {
    // Holds the drain lease: the uwh timer may be draining at the same minute.
    const { skipped, queue, retry } = await drainNotificationQueue(100).finally(() =>
      cleanupExpiredAuthEntries()
    );
    return { skipped, queue, retry };
  },
};

/** Jobs gated on the day of week (0 = Sunday, 1 = Monday). */
function buildWeeklyJobs(authRequest: NextRequest, dayOfWeek: number): Job[] {
  if (dayOfWeek === 0) {
    return [
      {
        name: 'weekly-digest',
        fn: () => runWeeklyDigest(authRequest).then((r) => r.json()),
      },
    ];
  }
  if (dayOfWeek === 1) {
    return [
      {
        name: 'weekly-insights',
        fn: async () => outcomeToJobResult(await sendWeeklyInsightsOnce()),
      },
    ];
  }
  return [];
}

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  // Deliberately no check-in on an auth failure: that is not a legitimate run,
  // and staying silent lets Sentry's missed-check-in alert fire instead of
  // recording a bogus success.
  if (authError) return authError;

  const startTime = Date.now();
  const now = new Date();
  const dayOfWeek = now.getUTCDay(); // 0 = Sunday, 1 = Monday
  const windowKey = dailyWindowKey(now);

  // One run at a time (cron_runs lock): Hobby may start the cron at any minute
  // of the hour, and the route can be called by hand with the same secret.
  const run = await beginDispatcherRun(windowKey);
  if (run.skipped) {
    logger.warn('[Dispatcher] Another run is in progress, skipping', { windowKey });
    return NextResponse.json({ success: true, skipped: true, timestamp: now.toISOString() });
  }
  const ctx = { parentRunId: run.runId, windowKey };

  const checkInId = openDispatcherCheckIn();

  try {
    // Build an authenticated NextRequest for route handlers that verify CRON_SECRET
    const authRequest = new NextRequest('http://localhost/api/cron/dispatcher', {
      headers: { authorization: request.headers.get('authorization') || '' },
    });

    const producers = [...buildDailyJobs(authRequest), ...buildWeeklyJobs(authRequest, dayOfWeek)];

    // --- Phase 1: producers in parallel; Phase 2: deliver what they enqueued ---
    const settled = await Promise.allSettled(producers.map((j) => runJob(j, ctx)));
    const queueResult = await runJob(queueJob, ctx);

    const results = settledResults(settled, queueResult);
    const { succeeded, failed } = countResults(results);

    closeDispatcherCheckIn(checkInId, failed);
    await finishDispatcherRun(run, results);

    // Non-2xx when any job failed. Individual /api/cron/* routes still return
    // 200-with-error-payload (no paging on known-degraded states), but the
    // dispatcher is the fleet's single status signal — if it always answers
    // 200, no external prober can ever tell a healthy run from a broken one.
    // Deliberate no-ops are already excluded upstream via `skipped`.
    return NextResponse.json(
      {
        success: failed === 0,
        summary: { total: results.length, succeeded, failed },
        totalDurationMs: Date.now() - startTime,
        jobs: results,
        dayOfWeek,
        timestamp: now.toISOString(),
      },
      { status: failed === 0 ? 200 : 500 }
    );
  } catch (error) {
    // Fan-out itself blew up (not a single job) — close the check-in as failed
    // so the monitor reports error rather than hanging until Sentry times it out.
    closeDispatcherCheckIn(checkInId, 1);
    await finishDispatcherRun(run, null);
    logger.error('[Dispatcher] Fan-out failed before results were aggregated', error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        dayOfWeek,
        timestamp: now.toISOString(),
      },
      { status: 500 }
    );
  }
}
