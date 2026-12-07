/**
 * Queue a notification for later delivery by the queue processor.
 *
 * The database keeps one `pending` row per (type, recipient, entity)
 * (`uq_notification_queue_one_pending_per_entity`, 2026-12-08). A producer that
 * runs twice — a cron rerun, a retried request — hits that index; the entry is
 * already queued, so the call succeeds with `skipped: true` instead of failing.
 */

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logError, logInfo, logNotificationQueued } from '@/lib/notifications/notification-logger';
import type { NotificationResult, QueueNotificationParams } from '@/types/notifications';
import type { Json } from '@/types/database.types';

type AdminClient = ReturnType<typeof createAdminClient>;

const UNIQUE_VIOLATION = '23505';

export async function queueNotification(
  params: QueueNotificationParams,
  client?: AdminClient
): Promise<NotificationResult> {
  const { type, recipientUserId, templateData, entityType, entityId } = params;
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
        template_data: templateData as unknown as Json,
        scheduled_for: scheduledFor.toISOString(),
        priority,
        entity_type: entityType,
        entity_id: entityId,
        status: 'pending',
      })
      .select('id')
      .single();

    if (queueError?.code === UNIQUE_VIOLATION) {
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
