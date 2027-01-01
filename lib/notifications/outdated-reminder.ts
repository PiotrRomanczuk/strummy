import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasCollaborationEnded } from '@/lib/access/ended-collaboration';
import { warsawToday } from '@/lib/services/billing/billing-dates';
import type { Database } from '@/types/database.types';

import { outdatedLessonChangeReason } from './outdated-lesson-change';

type Client = SupabaseClient<Database>;

const HOMEWORK_REMINDERS = ['assignment_due_reminder', 'assignment_overdue_alert'];
const PAYMENT_REMINDERS = ['payment_requested', 'payment_reminder'];

/** The pair behind a reminder, or null when its lesson, homework, payment or package is no longer open. */
function readOpenSubject(client: Client, type: string, id: string) {
  if (type === 'lesson_reminder_24h') {
    return client
      .from('lessons')
      .select('teacher_id, student_id')
      .eq('id', id)
      .eq('status', 'SCHEDULED')
      .is('deleted_at', null)
      .maybeSingle();
  }
  if (PAYMENT_REMINDERS.includes(type)) {
    return client
      .from('package_purchases')
      .select('teacher_id, student_id')
      .eq('id', id)
      .eq('status', 'pending')
      .maybeSingle();
  }
  if (type === 'package_expiring') {
    return client
      .from('package_purchases')
      .select('teacher_id, student_id')
      .eq('id', id)
      .eq('status', 'paid')
      .gte('expires_on', warsawToday(new Date()))
      .maybeSingle();
  }
  return client
    .from('assignments')
    .select('teacher_id, student_id')
    .eq('id', id)
    .in('status', ['not_started', 'in_progress', 'overdue'])
    .is('deleted_at', null)
    .maybeSingle();
}

/**
 * Why a reminder that has waited (in the queue, or after a failed mail) should
 * not go out any more, or null when it still should. The jobs choose what to
 * remind of; since then the lesson may have been cancelled, the homework done,
 * either of them deleted, the package paid, withdrawn or expired, or the collaboration ended. A mail
 * that a lesson was cancelled or moved is checked against the lesson as it is now
 * (`outdated-lesson-change.ts`); other notifications tell what has happened and are never outdated.
 *
 * Throws when the database does not answer: a reminder is not sent on a guess.
 */
export async function outdatedReminderReason(
  client: Client,
  notification: { notification_type: string; entity_id: string | null; template_data?: unknown }
): Promise<string | null> {
  const { notification_type, entity_id } = notification;
  const outdatedChange = await outdatedLessonChangeReason(client, notification);
  if (outdatedChange) return outdatedChange;

  const isReminder =
    notification_type === 'lesson_reminder_24h' ||
    notification_type === 'package_expiring' ||
    HOMEWORK_REMINDERS.includes(notification_type) ||
    PAYMENT_REMINDERS.includes(notification_type);
  if (!isReminder || !entity_id) return null;

  const { data, error } = await readOpenSubject(client, notification_type, entity_id);
  if (error) throw new Error(`the subject of a reminder could not be read: ${error.message}`);
  if (!data) return 'outdated: the lesson, homework, payment or package is no longer open';
  if (await hasCollaborationEnded(client, data)) return 'outdated: the collaboration has ended';
  return null;
}
