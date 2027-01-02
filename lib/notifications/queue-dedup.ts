import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logError } from '@/lib/notifications/notification-logger';
import type { NotificationType } from '@/types/notifications';

type TemplateData = Record<string, unknown>;

export interface QueuedRow {
  notification_type: NotificationType;
  recipient_profile_id: string;
  template_data: unknown;
  entity_type: string | null;
  entity_id: string | null;
}

/**
 * Reminders and digests come back about the same lesson, homework or person: a
 * lesson moved to another hour deserves a new reminder, a second run of the job
 * does not. These template values tell one occasion from the next. They must
 * not depend on the reader's language. The first set that both rows have
 * decides: lesson reminders queued earlier have no `scheduledAt`.
 * A type that is not here is told once per person and entity.
 */
const OCCASION: Partial<Record<NotificationType, readonly (readonly string[])[]>> = {
  lesson_reminder_24h: [['scheduledAt'], ['lessonDate', 'lessonTime']],
  assignment_due_reminder: [['dueOn']],
  assignment_overdue_alert: [['dueOn']],
  weekly_progress_digest: [['weekEndsOn']],
  // Two weeks before the last day and three days before it; again when the teacher moves that day.
  package_expiring: [['expiresOn', 'stage']],
  // A lesson can be moved, or cancelled and planned again, more than once: each save is news.
  lesson_cancelled: [['savedAt']],
  lesson_rescheduled: [['savedAt']],
};

/** Do two notices of one type about one thing tell the same news? */
export function isSameOccasion(type: NotificationType, a: TemplateData, b: TemplateData): boolean {
  const keySets = OCCASION[type];
  if (!keySets) return true;
  const keys = keySets.find((set) => set.every((key) => key in a && key in b));
  return keys !== undefined && keys.every((key) => a[key] === b[key]);
}

/**
 * Has this person already been told? A job can run twice, and a recap may have
 * been sent by hand. Sent mails and delivered queue rows are both looked at:
 * a recap sent by hand is only in `notification_log`, and a notification
 * delivered in the app only (all student mail switched off) is not there at all.
 *
 * If the lookup fails, the answer is "no": a second copy is better than none.
 */
export async function isAlreadyDelivered(row: QueuedRow): Promise<boolean> {
  if (!row.entity_type || !row.entity_id) return false;

  const supabase = createAdminClient();
  const delivered = (table: 'notification_log' | 'notification_queue') =>
    supabase
      .from(table)
      .select('template_data')
      .eq('notification_type', row.notification_type)
      .eq('recipient_profile_id', row.recipient_profile_id)
      .eq('entity_type', row.entity_type as string)
      .eq('entity_id', row.entity_id as string)
      .eq('status', 'sent')
      .order('created_at', { ascending: false })
      .limit(100);

  for (const { data, error } of await Promise.all([
    delivered('notification_log'),
    delivered('notification_queue'),
  ])) {
    if (error) logError('Duplicate lookup failed', new Error(error.message));
    const own = (row.template_data ?? {}) as TemplateData;
    const isTold = data?.some((earlier) =>
      isSameOccasion(row.notification_type, own, (earlier.template_data ?? {}) as TemplateData)
    );
    if (isTold) return true;
  }
  return false;
}
