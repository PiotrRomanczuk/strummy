import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';

const log = createLogger('songs');

/** Copies the sections of one song onto another; false when any of them is not saved. */
export async function copySongSections(
  supabase: SupabaseClient,
  fromSongId: string,
  toSongId: string
): Promise<boolean> {
  const { data: sections, error: readError } = await supabase
    .from('song_sections')
    .select('section_type, section_number, order_position, chords, lyrics, tab_notation, notes')
    .eq('song_id', fromSongId);
  if (readError) {
    log.error('Failed to fetch sections to duplicate', {
      songId: fromSongId,
      code: readError.code,
    });
    return false;
  }
  if (!sections || sections.length === 0) return true;

  const { error } = await supabase
    .from('song_sections')
    .insert(sections.map((section) => ({ ...section, song_id: toSongId })));
  if (error) {
    log.error('Failed to duplicate song sections', { songId: toSongId, code: error.code });
  }
  return !error;
}
