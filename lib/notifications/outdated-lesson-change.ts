import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LESSON_CHANGE_TYPES } from '@/lib/services/student-email-gate';
import type { Database } from '@/types/database.types';

import { isSameTime } from './lesson-change';

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

/**
 * Why a waiting mail about a cancelled or moved lesson is no longer true: the
 * lesson was planned again, moved once more, deleted, or its time has passed.
 * Null when it still is, and for every other type.
 *
 * Throws when the database does not answer, like `outdatedReminderReason`.
 */
export async function outdatedLessonChangeReason(
  client: SupabaseClient<Database>,
  row: { notification_type: string; entity_id: string | null; template_data?: unknown }
): Promise<string | null> {
  if (!LESSON_CHANGE_TYPES.has(row.notification_type) || !row.entity_id) return null;

  const { data: lesson, error } = await client
    .from('lessons')
    .select('status, scheduled_at, deleted_at')
    .eq('id', row.entity_id)
    .maybeSingle();
  if (error) throw new Error(`the changed lesson could not be read: ${error.message}`);
  if (!lesson || lesson.deleted_at) return 'outdated: the lesson is gone';

  const isCancellation = row.notification_type === 'lesson_cancelled';
  if (lesson.status !== (isCancellation ? 'CANCELLED' : 'SCHEDULED')) {
    return 'outdated: the lesson has changed again';
  }
  const told = (row.template_data ?? {}) as Record<string, unknown>;
  const at = text(isCancellation ? told.lessonAt : told.newAt);
  if (!at) return null;
  if (Date.parse(at) <= Date.now()) return 'outdated: the time of the lesson has passed';
  if (!isCancellation && !isSameTime(at, lesson.scheduled_at)) {
    return 'outdated: the lesson has been moved again';
  }
  return null;
}
