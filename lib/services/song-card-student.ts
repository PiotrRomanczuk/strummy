import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import type { SongCard } from '@/lib/music-theory/song-card';
import type { CardReview } from '@/lib/music-theory/song-card-review';
import * as z from 'zod';

import { fetchSongBpm, songCardFromRows } from './song-card-queries';
import { reviewFromRow } from './song-card-review';

const ResultSchema = z.object({
  analysis: z.unknown(),
  segments: z.unknown(),
  review: z.unknown(),
});

/**
 * The card as a student gets it (SNG-17): through `song_card_for_student`, which answers only for a song of the
 * student's own repertoire. It carries the capo advice, the degrees and the bass (#2421) and leaves out the drums
 * and the stem levels; they reach the card through the same parsing as the teacher's. Null when the student may
 * not open it or there is no analysis.
 */
export async function getSongCardForStudent(
  songId: string
): Promise<{ card: SongCard; review: CardReview } | null> {
  const supabase = await createClient();
  const [{ data, error }, songBpm] = await Promise.all([
    supabase.rpc('song_card_for_student', { p_song_id: songId }),
    fetchSongBpm(supabase, songId),
  ]);
  if (error) {
    logger.warn('[song-card] student card fetch failed', { songId, error });
    return null;
  }
  const parsed = ResultSchema.safeParse(data);
  if (!parsed.success) return null;
  const card = songCardFromRows(
    parsed.data.analysis ?? null,
    parsed.data.segments ?? null,
    songBpm
  );
  if (!card) return null;
  return { card, review: reviewFromRow(parsed.data.review ?? null, card.youtubeId) };
}
