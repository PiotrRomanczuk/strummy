import type { SupabaseClient } from '@supabase/supabase-js';
import type { CsvSongRow, SimilarSong } from '@/schemas/CsvSongImportSchema';

/**
 * Return today's date as DD.MM.YYYY (UTC).
 */
export function getTodayEuropeanDate(): string {
  const now = new Date();
  const day = String(now.getUTCDate()).padStart(2, '0');
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const year = now.getUTCFullYear();
  return `${day}.${month}.${year}`;
}

/**
 * Parse DD.MM.YYYY date string to ISO datetime string (noon UTC).
 * Returns null if invalid.
 */
export function parseEuropeanDate(dateStr: string): string | null {
  const match = dateStr.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match) return null;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);

  // Construct directly in UTC to avoid timezone shifts
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));

  // Validate the date components didn't overflow (e.g. Feb 30)
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date.toISOString();
}

/**
 * Group CSV rows by date string (original DD.MM.YYYY).
 * Rows with empty date are skipped (they should be routed to repertoire).
 * Returns a Map of date -> rows for that date.
 */
export function groupRowsByDate(rows: CsvSongRow[]): Map<string, CsvSongRow[]> {
  const groups = new Map<string, CsvSongRow[]>();
  for (const row of rows) {
    if (!row.date) continue;
    const existing = groups.get(row.date) || [];
    existing.push(row);
    groups.set(row.date, existing);
  }
  return groups;
}

export type SongMatchResult = {
  songId?: string;
  matchStatus: 'matched' | 'low_confidence' | 'new';
  matchedTitle?: string;
  matchScore?: number;
  songCreated: boolean;
  error?: string;
};

type SongCacheEntry = {
  id: string;
  matchStatus: 'matched' | 'low_confidence' | 'new';
  matchedTitle?: string;
  score?: number;
};

/**
 * Find or create a song by fuzzy matching. Uses a cache to avoid re-querying.
 */
export async function findOrCreateSong(
  supabase: SupabaseClient,
  title: string,
  author: string,
  validateOnly: boolean,
  songCache: Map<string, SongCacheEntry>,
  counters: { songsMatched: number; songsCreated: number }
): Promise<SongMatchResult> {
  const titleLower = title.toLowerCase().trim();

  const cached = songCache.get(titleLower);
  if (cached) {
    return {
      songId: cached.id,
      matchStatus: cached.matchStatus,
      matchedTitle: cached.matchedTitle,
      matchScore: cached.score,
      songCreated: false,
    };
  }

  let songId: string | undefined;
  let matchStatus: 'matched' | 'low_confidence' | 'new' = 'new';
  let matchedTitle: string | undefined;
  let matchScore: number | undefined;
  let songCreated = false;

  const { data: similar } = (await supabase.rpc('find_similar_songs', {
    search_title: title,
    threshold: 0.3,
    max_results: 1,
  })) as { data: SimilarSong[] | null };

  if (similar && similar.length > 0) {
    const best = similar[0];
    songId = best.id;
    matchScore = best.similarity;
    matchedTitle = best.title;
    matchStatus = best.similarity >= 0.6 ? 'matched' : 'low_confidence';
    if (matchStatus === 'matched') counters.songsMatched++;
  }

  if (!songId && !validateOnly) {
    const { data: newSong, error: songError } = await supabase
      .from('songs')
      // Title and author only: a draft until a teacher completes it.
      .insert({ title, author, is_draft: true })
      .select('id')
      .single();

    if (songError || !newSong) {
      return {
        matchStatus: 'new',
        songCreated: false,
        error: 'Failed to create song',
      };
    }
    songId = newSong.id;
    songCreated = true;
    counters.songsCreated++;
  }

  if (songId) {
    songCache.set(titleLower, { id: songId, matchStatus, matchedTitle, score: matchScore });
  }

  return { songId, matchStatus, matchedTitle, matchScore, songCreated };
}

/**
 * Puts a song into a student's repertoire without touching what is already
 * there: an existing entry keeps its status and history (an import must not
 * turn a mastered song back into "to learn"); one the student had removed
 * becomes active again. `kept` = nothing changed.
 */
export async function addToRepertoire(
  supabase: SupabaseClient,
  studentId: string,
  songId: string,
  teacherId: string
): Promise<'added' | 'kept' | 'failed'> {
  const { data: inserted, error } = await supabase
    .from('student_repertoire')
    .upsert(
      {
        student_id: studentId,
        song_id: songId,
        current_status: 'to_learn',
        assigned_by: teacherId,
        is_active: true,
        priority: 'normal',
      },
      { onConflict: 'student_id,song_id', ignoreDuplicates: true }
    )
    .select('id');
  if (error) return 'failed';
  if (inserted && inserted.length > 0) return 'added';

  const { data: revived, error: reviveError } = await supabase
    .from('student_repertoire')
    .update({ is_active: true })
    .eq('student_id', studentId)
    .eq('song_id', songId)
    .eq('is_active', false)
    .select('id');
  if (reviveError) return 'failed';
  return revived && revived.length > 0 ? 'added' : 'kept';
}
