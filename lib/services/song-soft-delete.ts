import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { createLogger } from '@/lib/logger';

const logger = createLogger('songs');

export const BulkDeleteIdsSchema = z.array(z.guid()).min(1).max(100);

export type SongDeleteRefusal = {
  id: string;
  reason: 'not_found' | 'in_active_lesson' | 'not_yours' | 'failed';
};

type RpcResult = { success: boolean; error?: string } | null;

function refusalReason(result: RpcResult): SongDeleteRefusal['reason'] {
  if (result?.error?.includes('active lesson')) return 'in_active_lesson';
  if (result?.error?.includes('not found')) return 'not_found';
  if (result?.error?.includes('teacher')) return 'not_yours';
  return 'failed';
}

/**
 * Moves one song to the bin through `soft_delete_song_with_cascade`: the only
 * way the app deletes a song. The function refuses a caller who is not staff
 * and a song that a scheduled or running lesson uses.
 */
export async function softDeleteSong(
  supabase: SupabaseClient,
  id: string,
  userId: string
): Promise<SongDeleteRefusal | null> {
  const { data, error } = await supabase.rpc('soft_delete_song_with_cascade', {
    song_uuid: id,
    user_uuid: userId,
  });
  if (error) {
    logger.error('soft_delete_song_with_cascade failed', { songId: id, code: error.code });
    return { id, reason: 'failed' };
  }
  const result = data as RpcResult;
  return result?.success ? null : { id, reason: refusalReason(result) };
}

export async function softDeleteSongs(
  supabase: SupabaseClient,
  ids: string[],
  userId: string
): Promise<{ deletedCount: number; refused: SongDeleteRefusal[] }> {
  const refused: SongDeleteRefusal[] = [];
  for (const id of ids) {
    const refusal = await softDeleteSong(supabase, id, userId);
    if (refusal) refused.push(refusal);
  }
  return { deletedCount: ids.length - refused.length, refused };
}
