/**
 * Dispatcher jobs made of several steps. Every step runs even when an earlier
 * one failed, and the job then answers `success: false` (`lib/api/job-outcome.ts`).
 */

import 'server-only';

import { createLogger } from '@/lib/logger';
import { syncAllTeacherCalendars } from '@/lib/services/calendar-sync-service';
import { updateStudentActivityStatus } from '@/lib/services/student-activity-service';
import { cleanupExpiredWebhooks, renewExpiringWebhooks } from '@/lib/services/webhook-renewal';
import {
  checkBounceRate,
  checkFailureRate,
  checkQueueBacklog,
} from '@/lib/services/notification-monitoring';
import { jobOutcome } from '@/lib/api/job-outcome';
import { sendDailyAdminSummaryOnce } from './owner-mails';

const log = createLogger('cron:composite-jobs');

/** Runs one step; a throw is noted in `problems` and answers null. */
async function attempt<T>(
  step: string,
  run: () => Promise<T>,
  problems: string[]
): Promise<T | null> {
  try {
    return await run();
  } catch (error) {
    log.error('job step failed', error, { step });
    problems.push(`${step} failed`);
    return null;
  }
}

export async function syncCalendarsAndUpdateStatus() {
  const problems: string[] = [];
  const sync = await attempt('calendar sync', syncAllTeacherCalendars, problems);
  if (sync?.errors.length) problems.push(`${sync.errors.length} calendar syncs failed`);
  const status = await attempt(
    'student status update',
    () => updateStudentActivityStatus(),
    problems
  );
  if (status?.failed) problems.push(`${status.failed} student status updates failed`);
  return { ...jobOutcome(problems), sync, status };
}

export async function renewAndCleanWebhooks() {
  const problems: string[] = [];
  const renewal = await attempt('webhook renewal', renewExpiringWebhooks, problems);
  if (renewal?.failed) problems.push(`${renewal.failed} webhook renewals failed`);
  const cleanup = await attempt('webhook cleanup', cleanupExpiredWebhooks, problems);
  return { ...jobOutcome(problems), renewal, cleanup };
}

export async function monitorNotifications() {
  const problems: string[] = [];
  await attempt('failure rate check', checkFailureRate, problems);
  await attempt('bounce rate check', checkBounceRate, problems);
  await attempt('queue backlog check', checkQueueBacklog, problems);
  // The hourly schedule sends it at 8 UTC; the daily dispatcher runs at 6, so here too.
  await attempt('daily summary', () => sendDailyAdminSummaryOnce(), problems);
  return jobOutcome(problems);
}
