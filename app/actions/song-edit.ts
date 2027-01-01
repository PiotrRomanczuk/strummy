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
    // Absent (an older form) means published: the field only ever keeps a draft a draft.
    is_draft: formData.get('is_draft') === 'true',
  });
  if (!parsed.success) return { errors: songIssuesToErrors(parsed.error.issues) };

  const { id, ...payload } = parsed.data;
  const supabase = await createClient();
  // A binned or unknown id matches no row and raises no error: read the row back.
  const { data: saved, error } = await supabase
    .from('songs')
    .update(payload)
    .eq('id', id)
    .is('deleted_at', null)
    .select('id');

  if (error) {
    logger.error('[song-edit] update error', { error: error.message, code: error.code });
    return { errors: { _form: 'save_failed' } };
  }
  if (!saved || saved.length === 0) return { errors: { _form: 'save_failed' } };

  revalidatePath(`/dashboard/songs/${id}`);
  redirect(`/dashboard/songs/${id}`);
}
