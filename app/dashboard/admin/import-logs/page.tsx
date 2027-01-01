import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';

import { ImportLogs } from '@/components/admin/import-logs/ImportLogs';
import type { AppleShortcutSongImportLog } from '@/components/admin/import-logs/import-logs.types';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

export async function generateMetadata() {
  const t = await getTranslations('ImportLogs');
  return { title: t('title') };
}

export default async function ImportLogsPage() {
  const { user, isAdmin } = await getUserWithRolesSSR();

  if (!user) redirect('/sign-in?redirect=/dashboard/admin/import-logs');
  if (!isAdmin) redirect('/dashboard');

  const t = await getTranslations('ImportLogs');
  const supabase = await createClient();
  const { data: logs, error } = await supabase
    .from('apple_shortcut_song_import_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    logger.error('Failed to fetch import logs:', error);
  }

  return (
    <div className="container mx-auto space-y-6 px-4 py-8">
      <ListPageHeader title={t('title')} subtitle={t('subtitle')} />

      <ImportLogs logs={(logs as AppleShortcutSongImportLog[] | null) ?? []} hasError={!!error} />
    </div>
  );
}
