'use client';

import { useTranslations } from 'next-intl';

import { SortableTableHead } from '@/components/ui/sortable-table-head';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useSortableTable } from '@/hooks/useSortableTable';
import { ImportLogsCards } from './ImportLogs.Cards';
import { ImportLogsTableRow } from './ImportLogsTable.Row';
import { getImportLogSortValue } from './import-logs.helpers';
import type { AppleShortcutSongImportLog } from './import-logs.types';

const HEAD = 'font-mono text-[10px] uppercase tracking-[.14em]';

/** Sortable table from md up, cards on a phone. Sorting is client-side on the fetched rows. */
export function ImportLogsTable({ logs }: { logs: AppleShortcutSongImportLog[] }) {
  const t = useTranslations('ImportLogs.columns');
  const { sortedItems, sortKey, direction, toggleSort } = useSortableTable(logs, {
    getSortValue: getImportLogSortValue,
    initialSortKey: 'created_at',
    initialDirection: 'desc',
  });
  const sort = { activeSortKey: sortKey, direction, onSort: toggleSort, className: HEAD };

  return (
    <>
      <div className="hidden overflow-x-auto rounded-[10px] border border-[var(--rule)] bg-[var(--card)] md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead sortKey="created_at" {...sort}>
                {t('date')}
              </SortableTableHead>
              <SortableTableHead sortKey="song_title" {...sort}>
                {t('song')}
              </SortableTableHead>
              <SortableTableHead sortKey="status" {...sort}>
                {t('status')}
              </SortableTableHead>
              <TableHead className={HEAD}>{t('source')}</TableHead>
              <TableHead className={HEAD}>{t('message')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedItems.map((log) => (
              <ImportLogsTableRow key={log.id} log={log} />
            ))}
          </TableBody>
        </Table>
      </div>
      <ImportLogsCards logs={sortedItems} />
    </>
  );
}
