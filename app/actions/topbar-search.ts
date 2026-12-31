'use server';

import { z } from 'zod';
import { containsFilter } from '@/lib/supabase/filter-pattern';

import { runAction, type ActionCaller } from '@/lib/auth/action-auth';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

const log = createLogger('topbar-search');

const RESULT_LIMIT = 5;
const QuerySchema = z.string().trim().min(2).max(100);

export type TopbarSearchResults = {
  songs: { id: string; title: string; author: string | null }[];
  students: { id: string; name: string | null }[];
};

const EMPTY: TopbarSearchResults = { songs: [], students: [] };

export async function searchTopbar(input: unknown): Promise<TopbarSearchResults> {
  const parsed = QuerySchema.safeParse(input);
  if (!parsed.success) return EMPTY;
  const query = parsed.data;
  // Any signed-in profile; a refusal shows no results, as before.
  return runAction(
    { name: 'searchTopbar' },
    (caller) => search(caller, query),
    () => EMPTY
  );
}

async function search(
  { isAdmin, isTeacher }: ActionCaller,
  query: string
): Promise<TopbarSearchResults> {
  const songMatches = containsFilter(['title', 'author'], query);
  const nameMatches = containsFilter(['full_name'], query);
  if (!songMatches || !nameMatches) return EMPTY;
  const supabase = await createClient();

  const songsQuery = supabase
    .from('songs')
    .select('id, title, author')
    .is('deleted_at', null)
    .or(songMatches)
    .order('title')
    .limit(RESULT_LIMIT);

  const canSearchStudents = isAdmin || isTeacher;
  const studentsQuery = canSearchStudents
    ? supabase
        .from('profiles')
        .select('id, full_name')
        .eq('is_student', true)
        .is('deleted_at', null)
        .or(nameMatches)
        .order('full_name')
        .limit(RESULT_LIMIT)
    : null;

  const [songs, students] = await Promise.all([songsQuery, studentsQuery]);
  if (songs.error) log.error('Song search failed', { code: songs.error.code });
  if (students?.error) log.error('Student search failed', { code: students.error.code });

  return {
    songs: songs.data ?? [],
    students: (students?.data ?? []).map(({ id, full_name }) => ({ id, name: full_name })),
  };
}
