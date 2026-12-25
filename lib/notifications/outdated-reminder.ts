import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasCollaborationEnded } from '@/lib/access/ended-collaboration';
import type { Database } from '@/types/database.types';

type Client = SupabaseClient<Database>;

const HOMEWORK_REMINDERS = ['assignment_due_reminder', 'assignment_overdue_alert'];

/** The pair behind a reminder, or null when its lesson or homework is no longer open. */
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
 * either of them deleted, or the collaboration ended. Notifications that are
 * not reminders tell what has happened and are never outdated.
 *
 * Throws when the database does not answer: a reminder is not sent on a guess.
 */
export async function outdatedReminderReason(
  client: Client,
  { notification_type, entity_id }: { notification_type: string; entity_id: string | null }
): Promise<string | null> {
  const isReminder =
    notification_type === 'lesson_reminder_24h' || HOMEWORK_REMINDERS.includes(notification_type);
  if (!isReminder || !entity_id) return null;

  const { data, error } = await readOpenSubject(client, notification_type, entity_id);
  if (error) throw new Error(`the subject of a reminder could not be read: ${error.message}`);
  if (!data) return 'outdated: the lesson or homework is no longer open';
  if (await hasCollaborationEnded(client, data)) return 'outdated: the collaboration has ended';
  return null;
}
