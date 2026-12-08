import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { youtubeId } from '@/lib/music-theory/song-card';
import { getSongCard } from '@/lib/services/song-card-queries';
import { getSongCardReview } from '@/lib/services/song-card-review';
import { songReadiness, type ChecklistItem } from '@/lib/services/song-week-checklist';

const SONG_COLUMNS = 'lyrics_with_chords, ultimate_guitar_link, tab_notation, notes';

/** The checklist of one song (staff session — RLS). Null when the song cannot be read. */
export async function getSongReadiness(songId: string): Promise<ChecklistItem[] | null> {
  const supabase = await createClient();
  const [song, exercises, card] = await Promise.all([
    supabase
      .from('songs')
      .select(SONG_COLUMNS)
      .eq('id', songId)
      .is('deleted_at', null)
      .maybeSingle(),
    supabase.from('song_exercises').select('recording_url').eq('song_id', songId),
    getSongCard(songId),
  ]);
  if (song.error || !song.data) {
    if (song.error) logger.warn('[song-week] song fetch failed', { songId, error: song.error });
    return null;
  }
  if (exercises.error)
    logger.warn('[song-week] exercises fetch failed', { songId, error: exercises.error });
  const videoId = card?.youtubeId ?? null;
  const review = await getSongCardReview(songId, videoId);
  // Exercises point at part numbers of one recording: those of a replaced recording do not count.
  const current = (exercises.data ?? []).filter(
    (row) => videoId === null || youtubeId(row.recording_url) === videoId
  );
  return songReadiness({
    card,
    review,
    lyricsWithChords: song.data.lyrics_with_chords,
    tabLink: song.data.ultimate_guitar_link,
    tabNotation: song.data.tab_notation,
    note: song.data.notes,
    exerciseCount: current.length,
  });
}
