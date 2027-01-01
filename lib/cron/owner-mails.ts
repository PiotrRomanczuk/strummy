/**
 * Scheduled mails sent straight by SMTP (not through the notification queue),
 * each at most once per window. Both the dispatcher and the job's own cron
 * route call these, so a rerun of either one does not mail anyone twice.
 */

import 'server-only';

import { sendAdminSongReport } from '@/lib/email/send-admin-report';
import { sendWeeklyInsights } from '@/lib/email/send-weekly-insights';
import { sendDailyAdminSummary } from '@/lib/services/notification-monitoring';
import { dailyWindowKey } from '@/lib/cron/cron-runs';
import { sendDeletionRequestReminder } from '@/lib/cron/deletion-request-reminder';
import { isoWeekWindowKey, runOncePerWindow } from '@/lib/cron/once-per-window';

/** Morning briefing to the owner, once per UTC day. */
export function sendDailyReportOnce(now: Date = new Date()) {
  return runOncePerWindow({
    name: 'daily-report',
    windowKey: dailyWindowKey(now),
    send: sendAdminSongReport,
    isSent: (result) => result.success,
  });
}

/** Notification statistics to the admins, once per UTC day. */
export function sendDailyAdminSummaryOnce(now: Date = new Date()) {
  return runOncePerWindow({
    name: 'admin-daily-summary',
    windowKey: dailyWindowKey(now),
    send: sendDailyAdminSummary,
    isSent: () => true,
  });
}

/** Account deletion requests near or past their term, to the admins, once per UTC day. */
export function sendDeletionRequestReminderOnce(now: Date = new Date()) {
  return runOncePerWindow({
    name: 'deletion-request-reminder',
    windowKey: dailyWindowKey(now),
    send: () => sendDeletionRequestReminder(now),
    isSent: (result) => result.success,
  });
}

/**
 * Weekly insights to every teacher, once per ISO week. A run that reached at
 * least one teacher counts as sent: repeating it would mail those teachers again.
 */
export function sendWeeklyInsightsOnce(now: Date = new Date()) {
  return runOncePerWindow({
    name: 'weekly-insights',
    windowKey: isoWeekWindowKey(now),
    send: sendWeeklyInsights,
    isSent: (result) => result.success || result.emailsSent > 0,
  });
}
