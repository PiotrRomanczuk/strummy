/**
 * Reads of `sync_conflicts` scoped to one teacher: the count the calendar
 * shows, and whether a given conflict belongs to the caller.
 *
 * A conflict has no owner column; it belongs to the teacher of its lesson
 * (`lessons.teacher_id`, a PROFILE id). The embed is `!inner` so the teacher
 * filter drops the conflict row, not only the embedded lesson.
 */
import type { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const log = createLogger('sync-conflicts');

const LESSON_OWNER = 'lesson:lessons!sync_conflicts_lesson_id_fkey!inner(teacher_id)';

/**
 * Pending conflicts on the teacher's lessons, or `null` when the count could
 * not be read (the calendar then shows no badge rather than a wrong zero).
 */
export async function countPendingConflicts(
  supabase: SupabaseClient,
  teacherProfileId: string
): Promise<number | null> {
  if (!teacherProfileId) return 0;
  const { count, error } = await supabase
    .from('sync_conflicts')
    .select(`id, ${LESSON_OWNER}`, { count: 'exact', head: true })
    .eq('status', 'pending')
    .eq('lesson.teacher_id', teacherProfileId);

  if (error) {
    log.error('Failed to count pending conflicts', { code: error.code });
    return null;
  }
  return count ?? 0;
}

/** True only when the conflict exists and its lesson is taught by this teacher. */
export async function isConflictOwnedBy(
  supabase: SupabaseClient,
  conflictId: string,
  teacherProfileId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from('sync_conflicts')
    .select(`id, ${LESSON_OWNER}`)
    .eq('id', conflictId)
    .eq('lesson.teacher_id', teacherProfileId)
    .maybeSingle();

  if (error) {
    log.error('Failed to read conflict owner', { code: error.code });
    return false;
  }
  return data !== null;
}
