import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { DebugDashboardClient } from './DebugDashboardClient';

export async function generateMetadata() {
  const t = await getTranslations('AdminDebug');
  return { title: t('title') };
}

export default async function AdminDebugPage() {
  const { user, isAdmin } = await getUserWithRolesSSR();

  if (!user) redirect('/sign-in?redirect=/dashboard/admin/debug');
  if (!isAdmin) redirect('/dashboard');

  return <DebugDashboardClient />;
}
