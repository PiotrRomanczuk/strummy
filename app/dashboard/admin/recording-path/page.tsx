import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { RecordingPath } from '@/components/songs/recording-path/RecordingPath';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getRecordingPath } from '@/lib/services/song-recording-path';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('RecordingPath');
  return { title: t('title') };
}

/** The owner's recording path. Admin only: the check is here, on the server, not just in the sidebar. */
export default async function RecordingPathPage() {
  const { user, isAdmin, profileId } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/admin/recording-path');
  if (!isAdmin) redirect('/dashboard');

  return (
    <div className="px-4 py-6 md:px-8 md:py-7">
      <RecordingPath path={await getRecordingPath(profileId)} />
    </div>
  );
}
