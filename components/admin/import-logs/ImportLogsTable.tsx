'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { DataList, type DataListColumn } from '@/components/shared/DataList';
import { resolveSortLink } from '@/components/shared/list-href.helpers';
import { ImportLogsTableRow } from './ImportLogsTable.Row';
import {
  IMPORT_LOG_SORT_PAIRS,
  IMPORT_LOG_TEMPLATE,
  parseImportLogSort,
  sortImportLogs,
} from './import-logs.helpers';
import type { AppleShortcutSongImportLog } from './import-logs.types';

/** Sortable list; the sort lives in `?sort=` and is applied to the fetched rows. */
export function ImportLogsTable({ logs }: { logs: AppleShortcutSongImportLog[] }) {
  const t = useTranslations('ImportLogs.columns');
  const active = parseImportLogSort(useSearchParams().get('sort'));

  const sortable = (label: string, pair: readonly [string, string]): DataListColumn => {
    const { next, direction } = resolveSortLink<string>(pair, active);
    return { label, sort: { href: `?sort=${next}`, direction } };
  };
  const columns: DataListColumn[] = [
    sortable(t('song'), IMPORT_LOG_SORT_PAIRS.song),
    sortable(t('date'), IMPORT_LOG_SORT_PAIRS.date),
    sortable(t('status'), IMPORT_LOG_SORT_PAIRS.status),
    { label: t('source') },
    { label: t('message') },
  ];

  return (
    <DataList columns={columns} template={IMPORT_LOG_TEMPLATE} dense>
      {sortImportLogs(logs, active).map((log) => (
        <ImportLogsTableRow key={log.id} log={log} />
      ))}
    </DataList>
  );
}
