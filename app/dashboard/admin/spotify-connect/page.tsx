import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { SpotifyConnectClient } from './SpotifyConnectClient';

export async function generateMetadata() {
  const t = await getTranslations('SpotifyConnect');
  return { title: t('metaTitle') };
}

export default async function SpotifyConnectPage() {
  const { user, isAdmin } = await getUserWithRolesSSR();

  if (!user) redirect('/sign-in?redirect=/dashboard/admin/spotify-connect');
  if (!isAdmin) redirect('/dashboard');

  return <SpotifyConnectClient />;
}
