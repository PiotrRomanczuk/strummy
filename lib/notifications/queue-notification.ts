/**
 * Queue a notification for later delivery by the queue processor.
 *
 * The database keeps one `pending` row per (type, recipient, entity)
 * (`uq_notification_queue_one_pending_per_entity`, 20261207221000). A producer that
 * runs twice — a cron rerun, a retried request — hits that index; the entry is
 * already queued, so the call succeeds with `skipped: true` instead of failing.
 * The trigger tr_notification_queue_skip_duplicate_pending drops such a row
 * (no row comes back); the index error remains only for a parallel race.
 */

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logError, logInfo, logNotificationQueued } from '@/lib/notifications/notification-logger';
import type { NotificationResult, QueueNotificationParams } from '@/types/notifications';
import type { Json } from '@/types/database.types';

type AdminClient = ReturnType<typeof createAdminClient>;

const UNIQUE_VIOLATION = '23505';

type TemplateData = Record<string, unknown>;

/** The table has no column for `alwaysInApp`, so the flag travels in `template_data`. */
const packTemplateData = ({ templateData, alwaysInApp }: QueueNotificationParams): TemplateData =>
  alwaysInApp ? { ...templateData, alwaysInApp } : templateData;

/** What `queueNotification` stored, as `sendNotification` takes it. */
export function unpackTemplateData(
  stored: TemplateData | null
): Pick<QueueNotificationParams, 'templateData' | 'alwaysInApp'> {
  const { alwaysInApp, ...templateData } = stored ?? {};
  return { templateData, alwaysInApp: alwaysInApp === true };
}

export async function queueNotification(
  params: QueueNotificationParams,
  client?: AdminClient
): Promise<NotificationResult> {
  const { type, recipientUserId, entityType, entityId } = params;
  const priority = params.priority ?? 5;
  const scheduledFor = params.scheduledFor ?? new Date();
  const context = {
    profile_id: recipientUserId,
    notification_type: type,
    entity_type: entityType,
    entity_id: entityId,
  };

  try {
    const supabase = client ?? createAdminClient();
    const { data: queueEntry, error: queueError } = await supabase
      .from('notification_queue')
      .insert({
        notification_type: type,
        recipient_profile_id: recipientUserId,
        template_data: packTemplateData(params) as unknown as Json,
        scheduled_for: scheduledFor.toISOString(),
        priority,
        entity_type: entityType,
        entity_id: entityId,
        status: 'pending',
      })
      .select('id')
      .maybeSingle();

    // No row and no error: the table's trigger dropped a duplicate pending
    // entry. 23505: a parallel insert won the race for the unique index.
    if ((!queueError && !queueEntry) || queueError?.code === UNIQUE_VIOLATION) {
      logInfo('Notification already queued for this entity; not queued again', context);
      return { success: true, skipped: true };
    }

    if (queueError || !queueEntry) {
      logError('Failed to queue notification', new Error('Failed to queue notification'), context);
      return { success: false, error: 'Failed to queue notification' };
    }

    logNotificationQueued(
      queueEntry.id,
      recipientUserId,
      type,
      scheduledFor.toISOString(),
      priority,
      {
        entity_type: entityType,
        entity_id: entityId,
      }
    );
    return { success: true, logId: queueEntry.id };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logError(
      'queueNotification error',
      error instanceof Error ? error : new Error(errorMessage),
      context
    );
    return { success: false, error: errorMessage };
  }
}
