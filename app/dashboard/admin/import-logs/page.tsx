import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';

import { ImportLogs } from '@/components/admin/import-logs/ImportLogs';
import type { AppleShortcutSongImportLog } from '@/components/admin/import-logs/import-logs.types';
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
      <header>
        <h1 className="font-serif text-[34px] font-normal leading-[1.1] tracking-[-0.02em]">
          {t('title')}
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--ink-4)]">{t('subtitle')}</p>
      </header>

      <ImportLogs logs={(logs as AppleShortcutSongImportLog[] | null) ?? []} hasError={!!error} />
    </div>
  );
}
