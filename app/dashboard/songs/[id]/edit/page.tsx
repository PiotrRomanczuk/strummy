import '@/app/design-tokens.css';

import { notFound, redirect } from 'next/navigation';

import { SongEditForm } from '@/components/songs/edit/SongEditForm';
import { mayChangeAuthored } from '@/lib/access/song-content-author';
import { createClient } from '@/lib/supabase/server';
import { keepLang, type RawLang } from '@/i18n/keep-lang';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { themeFontClass } from '@/components/shared/fonts.constants';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: RawLang }>;
};

export default async function EditSongPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { user, isAdmin, isTeacher, profileId } = await getUserWithRolesSSR();
  if (!user) redirect(`/sign-in?redirect=/dashboard/songs/${id}/edit`);
  if (!isAdmin && !isTeacher)
    redirect(keepLang(`/dashboard/songs/${id}`, (await searchParams).lang));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('songs')
    .select(
      'id, title, author, level, key, capo_fret, tempo, time_signature, release_year, chords, strumming_pattern, category, youtube_url, spotify_link_url, ultimate_guitar_link, tiktok_short_url, cover_image_url, lyrics_with_chords, tab_notation, notes, is_draft, created_by'
    )
    .eq('id', id)
    .is('deleted_at', null)
    .single();

  if (error || !data) notFound();
  // Someone else's song: its page says why and offers a copy.
  if (!mayChangeAuthored(data.created_by, profileId, isAdmin))
    redirect(keepLang(`/dashboard/songs/${id}`, (await searchParams).lang));

  return (
    <div className={themeFontClass}>
      <SongEditForm song={data as Parameters<typeof SongEditForm>[0]['song']} />
    </div>
  );
}
