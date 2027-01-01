import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';

const log = createLogger('repertoire-actions');

export type AssignmentTerms = { due_date?: string | null; goal_text?: string | null };

/**
 * Writes the due date and goal of an assignment onto the repertoire rows of one
 * song, also the rows a student already had. Only the given values are written:
 * an empty field keeps what is there. Returns how many rows hold the terms, 0
 * when there is nothing to write, or null when a row could not be changed.
 */
export async function saveAssignmentTerms(
  supabase: SupabaseClient,
  songId: string,
  studentIds: string[],
  terms: AssignmentTerms
): Promise<number | null> {
  const changes = {
    ...(terms.due_date ? { due_date: terms.due_date } : {}),
    ...(terms.goal_text ? { goal_text: terms.goal_text } : {}),
  };
  if (Object.keys(changes).length === 0) return 0;

  // RLS refusing an update is not an error: it changes no row. Count the rows.
  const { data, error } = await supabase
    .from('student_repertoire')
    .update(changes)
    .eq('song_id', songId)
    .in('student_id', studentIds)
    .select('id');
  if (error) log.error('Failed to save assignment terms', { songId, code: error.code });
  const saved = data?.length ?? 0;
  return error || saved < new Set(studentIds).size ? null : saved;
}
