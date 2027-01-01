'use server';

import { redirect } from 'next/navigation';

import { sameText } from '@/lib/supabase/filter-pattern';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { readSongFormData } from '@/lib/songs/song-form-data';
import { songWriteRefusal } from '@/lib/songs/song-write-guard';
import { SongCreateSchema, songIssuesToErrors, type SongFormState } from '@/schemas/SongFormSchema';

export async function createSongAction(
  _prev: SongFormState,
  formData: FormData
): Promise<SongFormState> {
  // Only teachers and admins write the catalogue, and demo accounts are
  // read-only. RLS alone let a demo TEACHER insert; the role is now explicit.
  const refusal = await songWriteRefusal();
  if (refusal) return { errors: { _form: refusal } };

  const parsed = SongCreateSchema.safeParse({
    ...readSongFormData(formData),
    is_draft: formData.get('is_draft') === 'true',
  });
  if (!parsed.success) return { errors: songIssuesToErrors(parsed.error.issues) };

  const supabase = await createClient();

  // Exact case-insensitive title + author match: single, deliberate entry
  // (the CSV importer has its own fuzzy check).
  const { data: existing } = await supabase
    .from('songs')
    .select('id')
    .filter('title', 'imatch', sameText(parsed.data.title))
    .filter('author', 'imatch', sameText(parsed.data.author))
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle();

  if (existing) return { errors: { _form: 'duplicate' } };

  const { data, error } = await supabase.from('songs').insert(parsed.data).select('id').single();

  if (error) {
    logger.error('[song-form] insert error', { error: error.message, code: error.code });
    return { errors: { _form: 'save_failed' } };
  }

  redirect(`/dashboard/songs/${data.id}`);
}
