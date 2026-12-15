'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ImportLogsFilter } from './ImportLogs.Filter';
import { ImportLogsTable } from './ImportLogsTable';
import { countByFilter, filterLogs, type ImportLogFilter } from './import-logs.helpers';
import type { AppleShortcutSongImportLog } from './import-logs.types';

interface Props {
  logs: AppleShortcutSongImportLog[];
  /** The query failed: show it, never an empty table. */
  hasError: boolean;
}

/** Import log list: error / empty / filtered-empty states, status filter and the table. */
export function ImportLogs({ logs, hasError }: Props) {
  const t = useTranslations('ImportLogs');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [filter, setFilter] = useState<ImportLogFilter>('all');
  const counts = useMemo(() => countByFilter(logs), [logs]);
  const visible = useMemo(() => filterLogs(logs, filter), [logs, filter]);

  if (hasError) {
    return (
      <Alert variant="destructive" className="flex items-center justify-between gap-3">
        <AlertDescription className="text-sm">{t('loadError')}</AlertDescription>
        <Button
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={() => startTransition(() => router.refresh())}
        >
          {t('retry')}
        </Button>
      </Alert>
    );
  }

  if (logs.length === 0) {
    return <EmptyState variant="card" title={t('empty')} />;
  }

  return (
    <div className="space-y-3">
      <ImportLogsFilter value={filter} counts={counts} onChange={setFilter} />
      {visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--ink-3)]">{t('emptyFiltered')}</p>
      ) : (
        <ImportLogsTable logs={visible} />
      )}
    </div>
  );
}
