import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';

import { mayChangeAuthored } from './song-content-author';

const log = createLogger('song-author');

export const NOT_YOUR_SONG = 'Only the teacher who added the song or an admin can change it';

export type SongChangeRefusal = { error: string; status: 403 | 404 | 500 };

/**
 * For the song API, which writes with the service role: no policy stands
 * behind it, so the rule of `songs_update_staff` is checked here. Null = the
 * caller may change the song.
 */
export async function songChangeRefusal(
  supabase: SupabaseClient,
  songId: string,
  caller: { profileId?: string | null; isAdmin?: boolean }
): Promise<SongChangeRefusal | null> {
  if (caller.isAdmin) return null;
  const { data, error } = await supabase
    .from('songs')
    .select('created_by')
    .eq('id', songId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    log.error('author check failed', { songId, code: error.code });
    return { error: 'Internal server error', status: 500 };
  }
  if (!data) return { error: 'Song not found', status: 404 };
  if (mayChangeAuthored(data.created_by, caller.profileId, false)) return null;
  return { error: NOT_YOUR_SONG, status: 403 };
}
