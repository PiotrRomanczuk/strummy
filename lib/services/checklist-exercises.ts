import 'server-only';

import { createTypedClient } from '@/lib/supabase/typed-server';
import { createLogger } from '@/lib/logger';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';

const log = createLogger('checklist-exercises');

export type ChecklistExercise = {
  id: string;
  title: string;
  tabNotation: string | null;
  tempo: number | null;
  level: string | null;
};

/**
 * Exercises (songs rows) linked from checklist items, fetched in one query with
 * the session client (students read non-deleted songs through RLS). Ids that do
 * not resolve are simply absent; on a read error the result is empty, so every
 * item renders as a plain one.
 */
export async function getChecklistExercises(items: ChecklistItem[]): Promise<ChecklistExercise[]> {
  const ids = [...new Set(items.map((i) => i.song_id).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return [];

  const supabase = await createTypedClient();
  const { data, error } = await supabase
    .from('songs')
    .select('id, title, tab_notation, tempo, level')
    .in('id', ids)
    .is('deleted_at', null);

  if (error) {
    log.warn('exercise read failed', { error: error.message, code: error.code });
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    tabNotation: row.tab_notation,
    tempo: row.tempo,
    level: row.level,
  }));
}
