import 'server-only';

import {
  ANONYMIZED_EMAIL_LIKE,
  DELETION_GRACE_PERIOD_DAYS,
  DELETION_REQUESTS_PATH,
} from '@/lib/auth/account-deletion.constants';
import { appBaseUrl } from '@/lib/config/app-base-url';
import {
  createParagraph,
  createSectionHeading,
  generateBaseEmailHtml,
} from '@/lib/email/templates/base-template';
import { createLogger } from '@/lib/logger';
import { sendAdminEmail } from '@/lib/services/notification-monitoring';
import { createAdminClient } from '@/lib/supabase/admin';

const log = createLogger('cron:deletion-request-reminder');

const DAY_MS = 86_400_000;
/** The admins hear about a request this many days before its term. */
const NOTICE_DAYS = 7;

export interface DueDeletionRequests {
  /** Past the 30 days. */
  overdue: number;
  /** Due within the next NOTICE_DAYS days. */
  dueSoon: number;
}

/** Open deletion requests near or past their term, counted by the age of the request. */
export async function countDueDeletionRequests(
  now: Date,
  admin = createAdminClient()
): Promise<DueDeletionRequests> {
  const requestedBefore = async (days: number) => {
    const { count, error } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .lte('deletion_requested_at', new Date(now.getTime() - days * DAY_MS).toISOString())
      .not('email', 'like', ANONYMIZED_EMAIL_LIKE);
    if (error || count === null) {
      log.error('Could not count the deletion requests', { code: error?.code });
      // A throw keeps the once-a-day window open: nobody was told.
      throw new Error('Could not count the deletion requests');
    }
    return count;
  };
  const [overdue, near] = await Promise.all([
    requestedBefore(DELETION_GRACE_PERIOD_DAYS),
    requestedBefore(DELETION_GRACE_PERIOD_DAYS - NOTICE_DAYS),
  ]);
  return { overdue, dueSoon: Math.max(0, near - overdue) };
}

function reminderMail({ overdue, dueSoon }: DueDeletionRequests) {
  const subject =
    overdue > 0
      ? `Account deletion requests past their term: ${overdue}`
      : `Account deletion requests due within ${NOTICE_DAYS} days: ${dueSoon}`;
  const link = `${appBaseUrl()}${DELETION_REQUESTS_PATH}`;
  const bodyContent = [
    createSectionHeading('Account deletion requests'),
    createParagraph(
      `Past the ${DELETION_GRACE_PERIOD_DAYS} days: <strong>${overdue}</strong><br>` +
        `Due within ${NOTICE_DAYS} days: <strong>${dueSoon}</strong>`
    ),
    createParagraph(
      `Nothing is deleted automatically. Open the list to settle them: <a href="${link}">${link}</a>`
    ),
  ].join('\n');
  return {
    subject,
    html: generateBaseEmailHtml({ subject, preheader: subject, bodyContent }),
  };
}

/**
 * Tells the admins that deletion requests wait for them; no mail when none does.
 * Counts only: who asked is on the screen behind the link.
 */
export async function sendDeletionRequestReminder(
  now: Date = new Date(),
  countDue: (now: Date) => Promise<DueDeletionRequests> = countDueDeletionRequests
) {
  const due = await countDue(now);
  if (due.overdue + due.dueSoon === 0) return { success: true, mailed: false, ...due };
  const { subject, html } = reminderMail(due);
  await sendAdminEmail(subject, html);
  return { success: true, mailed: true, ...due };
}
