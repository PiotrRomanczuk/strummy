'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { readSongFormData } from '@/lib/songs/song-form-data';
import { songWriteRefusal } from '@/lib/songs/song-write-guard';
import { SongEditSchema, songIssuesToErrors, type SongFormState } from '@/schemas/SongFormSchema';

export async function updateSongAction(
  _prev: SongFormState,
  formData: FormData
): Promise<SongFormState> {
  // This action had no role check and leaned on RLS alone: a student calling
  // it directly now gets `forbidden`, a demo account `demo_blocked`.
  const refusal = await songWriteRefusal();
  if (refusal) return { errors: { _form: refusal } };

  const parsed = SongEditSchema.safeParse({
    ...readSongFormData(formData),
    id: String(formData.get('id') ?? ''),
  });
  if (!parsed.success) return { errors: songIssuesToErrors(parsed.error.issues) };

  const { id, ...payload } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from('songs').update(payload).eq('id', id);

  if (error) {
    logger.error('[song-edit] update error', { error: error.message, code: error.code });
    return { errors: { _form: 'save_failed' } };
  }

  revalidatePath(`/dashboard/songs/${id}`);
  redirect(`/dashboard/songs/${id}`);
}
