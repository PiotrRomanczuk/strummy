import 'server-only';

import { withoutEndedPairs } from '@/lib/access/ended-collaboration';

import type { AdminClient, BillingNotice } from './billing-notice';
import { findLessonsLowNotices } from './lessons-low-notices';
import { findPaymentNotices } from './payment-notices';
import { queueNotification } from './queue-notification';

const ENTITY = 'package_purchase';

/** Each notice is given once per sale and person, whatever became of it in the queue. */
async function withoutGiven(admin: AdminClient, notices: BillingNotice[]) {
  if (notices.length === 0) return [];
  const { data, error } = await admin
    .from('notification_queue')
    .select('notification_type, entity_id')
    .eq('entity_type', ENTITY)
    .in('entity_id', [...new Set(notices.map((notice) => notice.purchaseId))]);
  if (error) throw new Error(`earlier billing notices could not be read: ${error.message}`);
  const given = new Set(data.map((row) => `${row.notification_type}:${row.entity_id}`));
  return notices.filter((notice) => !given.has(`${notice.type}:${notice.purchaseId}`));
}

/**
 * Queue what billing has to tell people: what to pay after a sale, a reminder
 * after the payment date, a payment that came through inFakt, and paid lessons
 * running out. Billing itself knows nothing about notices: this reads its
 * tables just before the queue is drained, so a sale withdrawn at once is never
 * announced and the payment link is already there.
 *
 * Runs under the drain's lease, so two runs never overlap. Throws when the
 * database does not answer.
 */
export async function queueBillingNotices(admin: AdminClient, now = new Date()): Promise<number> {
  const found = [
    ...(await findPaymentNotices(admin, now)),
    ...(await findLessonsLowNotices(admin, now)),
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
