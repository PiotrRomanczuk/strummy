import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { SongForm } from '@/components/songs/form/SongForm';
import { keepLang, type RawLang } from '@/i18n/keep-lang';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { themeFontClass } from '@/components/shared/fonts.constants';

export default async function NewSongPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: RawLang }>;
}) {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/songs/new');
  }
  if (!isAdmin && !isTeacher) {
    redirect(keepLang('/dashboard', (await searchParams).lang));
  }

  return (
    <div className={themeFontClass}>
      <SongForm />
    </div>
  );
}
