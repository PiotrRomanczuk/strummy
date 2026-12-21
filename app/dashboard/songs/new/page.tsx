import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { SongForm } from '@/components/songs/form/SongForm';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { themeFontClass } from '@/components/shared/fonts.constants';

export default async function NewSongPage() {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/songs/new');
  }
  if (!isAdmin && !isTeacher) {
    redirect('/dashboard');
  }

  return (
    <div className={themeFontClass}>
      <SongForm />
    </div>
  );
}
