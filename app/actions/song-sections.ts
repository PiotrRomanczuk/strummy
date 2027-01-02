'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import {
  DeleteSongSectionSchema,
  SongSectionInputSchema,
  type SongSectionInput,
} from '@/schemas/SongSectionSchema';

type Result = { success: true } | { error: string };

/** Staff only; RLS (song_sections_write_staff) also holds a teacher to the songs they added. */
async function requireStaff(): Promise<{ error: string } | null> {
  const { user, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };
  if (!user || !(isAdmin || isTeacher)) return { error: 'Only a teacher can edit song sections' };
  return null;
}

export async function saveSongSection(input: SongSectionInput): Promise<Result> {
  const denied = await requireStaff();
  if (denied) return denied;

  const parsed = SongSectionInputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { id, ...section } = parsed.data;

  const { data: saved, error } = id
    ? await supabase
        .from('song_sections')
        .update(section)
        .eq('id', id)
        .eq('song_id', section.song_id)
        .select('id')
    : await supabase.from('song_sections').insert(section).select('id');
  if (error) return { error: error.message };
  // RLS refusing an update is not an error: it changes no row.
  if (!saved?.length) return { error: 'Section not found' };

  revalidatePath(`/dashboard/songs/${section.song_id}`);
  return { success: true };
}

export async function deleteSongSection(input: { id: string; song_id: string }): Promise<Result> {
  const denied = await requireStaff();
  if (denied) return denied;

  const parsed = DeleteSongSectionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('song_sections')
    .delete()
    .eq('id', parsed.data.id)
    .eq('song_id', parsed.data.song_id)
    .select('id');
  if (error) return { error: error.message };
  if (!data?.length) return { error: 'Section not found' };

  revalidatePath(`/dashboard/songs/${parsed.data.song_id}`);
  return { success: true };
}
