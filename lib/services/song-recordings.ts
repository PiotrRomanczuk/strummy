import 'server-only';

import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import {
  RECORDING_KINDS,
  SongRecordingRowSchema,
  type SongRecording,
} from '@/schemas/SongRecordingSchema';

const log = createLogger('song-recordings');

/**
 * The teacher's recordings of one song, whole song first, then by age; null when they could not be read, so the
 * page does not tell the teacher there are none. RLS decides whose songs: staff all, a student the ones given to them.
 */
export async function listRecordingsOfSong(songId: string): Promise<SongRecording[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('song_recordings')
    .select('id, kind, url, created_by')
    .eq('song_id', songId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(50);
  if (error) {
    log.error('Could not load recordings', { songId, code: error.code });
    return null;
  }
  return data
    .flatMap((row) => {
      const parsed = SongRecordingRowSchema.safeParse(row);
      if (!parsed.success) return [];
      const { created_by: createdBy, ...recording } = parsed.data;
      return [{ ...recording, createdBy }];
    })
    .sort((a, b) => RECORDING_KINDS.indexOf(a.kind) - RECORDING_KINDS.indexOf(b.kind));
}
