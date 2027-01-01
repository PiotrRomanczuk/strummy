'use server';

import { revalidatePath } from 'next/cache';
import * as z from 'zod';

import { mayChangeAuthored } from '@/lib/access/song-content-author';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { reviewRecordingUrl } from '@/lib/services/song-card-review';
import { CreateSongExerciseSchema } from '@/schemas/SongExerciseSchema';

type CreateResult =
  { exerciseId: string } | { error: 'forbidden' | 'invalid' | 'duplicate' | 'failed' };
type DeleteResult = { deleted: true } | { error: 'forbidden' | 'invalid' | 'failed' };

const UNIQUE_VIOLATION = '23505';

/** Saves one part of a song, at a tempo, as a named exercise, signed by its author. Staff only; RLS enforces it again. */
export async function createSongExercise(input: unknown): Promise<CreateResult> {
  const parsed = CreateSongExerciseSchema.safeParse(input);
  if (!parsed.success) return { error: 'invalid' };
  const { isAdmin, isTeacher, isDevelopment, profileId } = await getUserWithRolesSSR();
  if ((!isAdmin && !isTeacher) || !profileId) return { error: 'forbidden' };
  if (guardTestAccountMutation(isDevelopment)) return { error: 'forbidden' };

  const exercise = parsed.data;
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from('song_exercises')
    .insert({
      song_id: exercise.songId,
      recording_url: reviewRecordingUrl(exercise.videoId),
      part_n: exercise.partN,
      name: exercise.name,
      kind: exercise.kind,
      tempo_percent: exercise.tempoPercent,
      source: exercise.source,
      note: exercise.note,
      created_by: profileId,
    })
    .select('id')
    .single();
  if (error || !row) {
    if (error?.code === UNIQUE_VIOLATION) return { error: 'duplicate' };
    logger.error('[song-exercises] create failed', { songId: exercise.songId, error });
    return { error: 'failed' };
  }
  revalidatePath('/dashboard/exercises');
  return { exerciseId: row.id };
}

/** Removes an exercise from the library: its author or an admin. RLS enforces it again. */
export async function deleteSongExercise(exerciseId: string): Promise<DeleteResult> {
  if (!z.string().uuid().safeParse(exerciseId).success) return { error: 'invalid' };
  const { isAdmin, isTeacher, isDevelopment, profileId } = await getUserWithRolesSSR();
  if (!isAdmin && !isTeacher) return { error: 'forbidden' };
  if (guardTestAccountMutation(isDevelopment)) return { error: 'forbidden' };

  const supabase = await createClient();
  // RLS refusing a delete changes 0 rows without an error: read the author first.
  const { data: row, error: readError } = await supabase
    .from('song_exercises')
    .select('created_by')
    .eq('id', exerciseId)
    .maybeSingle();
  if (readError || !row) {
    logger.error('[song-exercises] delete lookup failed', { exerciseId, code: readError?.code });
    return { error: 'failed' };
  }
  if (!mayChangeAuthored(row.created_by, profileId, isAdmin)) return { error: 'forbidden' };

  const { data: removed, error } = await supabase
    .from('song_exercises')
    .delete()
    .eq('id', exerciseId)
    .select('id');
  if (error || !removed || removed.length === 0) {
    logger.error('[song-exercises] delete failed', { exerciseId, code: error?.code });
    return { error: 'failed' };
  }
  revalidatePath('/dashboard/exercises');
  return { deleted: true };
}
