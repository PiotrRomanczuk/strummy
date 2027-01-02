import 'server-only';

import {
  DELETION_GRACE_PERIOD_DAYS,
  DELETION_REQUESTS_PATH,
} from '@/lib/auth/account-deletion.constants';
import { appBaseUrl } from '@/lib/config/app-base-url';
import {
  createParagraph,
  createSectionHeading,
  generateBaseEmailHtml,
} from '@/lib/email/templates/base-template';
import { sendAdminEmail } from '@/lib/services/notification-monitoring';

import {
  countDueDeletionRequests,
  NOTICE_DAYS,
  type DueDeletionRequests,
} from './due-deletion-requests';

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
