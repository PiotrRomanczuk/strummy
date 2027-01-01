'use server';

import { revalidatePath } from 'next/cache';
import * as z from 'zod';

import { mayChangeAuthored } from '@/lib/access/song-content-author';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { AddSongRecordingSchema } from '@/schemas/SongRecordingSchema';

const log = createLogger('song-recordings');

type AddResult =
  { recordingId: string } | { error: 'forbidden' | 'invalid_link' | 'duplicate' | 'failed' };
type DeleteResult = { deleted: true } | { error: 'forbidden' | 'failed' };

const UNIQUE_VIOLATION = '23505';

/** The signed-in teacher or admin, or null; a demo account changes nothing. */
async function staffCaller(): Promise<{ profileId: string; isAdmin: boolean } | null> {
  const { isAdmin, isTeacher, isDevelopment, profileId } = await getUserWithRolesSSR();
  if ((!isAdmin && !isTeacher) || !profileId) return null;
  return guardTestAccountMutation(isDevelopment) ? null : { profileId, isAdmin };
}

/** Adds a link to the teacher's recording of a song. Staff only; RLS enforces it again. */
export async function addSongRecording(input: unknown): Promise<AddResult> {
  const caller = await staffCaller();
  if (!caller) return { error: 'forbidden' };
  const parsed = AddSongRecordingSchema.safeParse(input);
  if (!parsed.success) {
    const isLink = parsed.error.issues.every((issue) => issue.path[0] === 'url');
    return { error: isLink ? 'invalid_link' : 'failed' };
  }

  const { songId, kind, url } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('song_recordings')
    .insert({ song_id: songId, kind, url, created_by: caller.profileId })
    .select('id')
    .single();
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { error: 'duplicate' };
    log.error('Could not add a recording', { songId, code: error.code });
    return { error: 'failed' };
  }
  revalidatePath(`/dashboard/songs/${songId}`);
  return { recordingId: data.id };
}

/** Removes a link: whoever added it, or an admin. RLS enforces it again. */
export async function deleteSongRecording(recordingId: string): Promise<DeleteResult> {
  const caller = await staffCaller();
  if (!caller) return { error: 'forbidden' };
  if (!z.string().uuid().safeParse(recordingId).success) return { error: 'failed' };

  const supabase = await createClient();
  // RLS refusing a delete changes 0 rows without an error: read the author first.
  const { data: row, error: readError } = await supabase
    .from('song_recordings')
    .select('song_id, created_by')
    .eq('id', recordingId)
    .maybeSingle();
  if (readError || !row) {
    log.error('Recording to delete not found', { recordingId, code: readError?.code });
    return { error: 'failed' };
  }
  if (!mayChangeAuthored(row.created_by, caller.profileId, caller.isAdmin)) {
    return { error: 'forbidden' };
  }

  const { data: removed, error } = await supabase
    .from('song_recordings')
    .delete()
    .eq('id', recordingId)
    .select('id');
  if (error || !removed?.length) {
    log.error('Could not delete a recording', { recordingId, code: error?.code });
    return { error: 'failed' };
  }
  revalidatePath(`/dashboard/songs/${row.song_id}`);
  return { deleted: true };
}
