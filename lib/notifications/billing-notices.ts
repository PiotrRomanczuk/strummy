import 'server-only';

import { withoutEndedPairs } from '@/lib/access/ended-collaboration';

import type { AdminClient, BillingNotice } from './billing-notice';
import { findLessonsLowNotices } from './lessons-low-notices';
import { findPackageExpiringNotices } from './package-expiring-notices';
import { findPaymentNotices } from './payment-notices';
import { isSameOccasion } from './queue-dedup';
import { queueNotification } from './queue-notification';

const ENTITY = 'package_purchase';

type TemplateData = BillingNotice['templateData'];

/**
 * Each notice is given once per sale, whatever became of it in the queue. The one about a
 * package near its last day comes twice, and again when the teacher moves that day.
 */
async function withoutGiven(admin: AdminClient, notices: BillingNotice[]) {
  if (notices.length === 0) return [];
  const { data, error } = await admin
    .from('notification_queue')
    .select('notification_type, entity_id, template_data')
    .eq('entity_type', ENTITY)
    .in('entity_id', [...new Set(notices.map((notice) => notice.purchaseId))]);
  if (error) throw new Error(`earlier billing notices could not be read: ${error.message}`);
  return notices.filter(
    (notice) =>
      !data.some(
        (row) =>
          row.notification_type === notice.type &&
          row.entity_id === notice.purchaseId &&
          isSameOccasion(notice.type, notice.templateData, row.template_data as TemplateData)
      )
  );
}

/**
 * Queue what billing has to tell people: what to pay after a sale, a reminder
 * after the payment date, a payment that came through inFakt, paid lessons
 * running out, and a package near its last day. Billing itself knows nothing
 * about notices: this reads its tables just before the queue is drained, so a
 * sale withdrawn at once is never announced and the payment link is already there.
 *
 * Runs under the drain's lease, so two runs never overlap. Throws when the
 * database does not answer.
 */
export async function queueBillingNotices(admin: AdminClient, now = new Date()): Promise<number> {
  const found = [
    ...(await findPaymentNotices(admin, now)),
    ...(await findLessonsLowNotices(admin, now)),
    ...(await findPackageExpiringNotices(admin, now)),
  ];
  const due = await withoutEndedPairs(admin, await withoutGiven(admin, found));
  let queued = 0;
  for (const notice of due) {
    const result = await queueNotification(
      {
        type: notice.type,
        recipientUserId: notice.recipientUserId,
        templateData: notice.templateData,
        entityType: ENTITY,
        entityId: notice.purchaseId,
        scheduledFor: now,
      },
      admin
    );
    if (result.success && !result.skipped) queued += 1;
  }
  return queued;
}
