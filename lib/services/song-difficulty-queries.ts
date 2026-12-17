import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { fetchAllRows } from '@/lib/services/fetch-all-rows';
import {
  matchesDifficulty,
  type DifficultyFilter,
  type SongDifficultyMetrics,
} from '@/lib/music-theory/song-difficulty';

type SupabaseLike = Awaited<ReturnType<typeof createClient>>;

/** A row of `public.song_difficulty_metrics()`; the generated type says number, but an unmeasured value is null. */
type MetricsRow = {
  song_id: string;
  barre_share: number | null;
  chord_changes_per_bar: number | null;
  strum_off_beat: number | null;
  strum_sixteenths: number | null;
  chord_count: number | null;
};

const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export const toDifficultyMetrics = (row: MetricsRow): SongDifficultyMetrics => ({
  barreShare: num(row.barre_share),
  chordChangesPerBar: num(row.chord_changes_per_bar),
  strumOffBeat: num(row.strum_off_beat),
  strumSixteenths: num(row.strum_sixteenths),
  chordCount: num(row.chord_count),
});

async function loadMetricRows(supabase: SupabaseLike): Promise<MetricsRow[]> {
  // Paged: PostgREST stops an unranged RPC result at 1000 rows too.
  return fetchAllRows<MetricsRow>(
    (from, to) => supabase.rpc('song_difficulty_metrics').order('song_id').range(from, to),
    'song difficulty filter query failed'
  );
}

/**
 * Ids of the songs whose recording passes a difficulty filter (rules in `lib/music-theory/song-difficulty.ts`).
 * Read through the security-definer RPC, so students get the numbers without reading `song_analyses`.
 * A song with no analysis never passes.
 */
export async function getSongIdsByDifficulty(
  supabase: SupabaseLike,
  filter: DifficultyFilter
): Promise<string[]> {
  const rows = await loadMetricRows(supabase);
  return rows
    .filter((row) => matchesDifficulty(toDifficultyMetrics(row), filter))
    .map((row) => row.song_id);
}

/**
 * One song's recording metrics, for the "level from the recording" hint. Null when the song has none or the
 * fetch fails: the hint is an extra and must never take the song page down.
 */
export async function getSongDifficultyMetrics(
  songId: string
): Promise<SongDifficultyMetrics | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .rpc('song_difficulty_metrics')
      .eq('song_id', songId)
      .maybeSingle<MetricsRow>();
    if (error) throw error;
    return data ? toDifficultyMetrics(data) : null;
  } catch (error) {
    logger.warn('[song-difficulty] fetch failed', { songId, error });
    return null;
  }
}
