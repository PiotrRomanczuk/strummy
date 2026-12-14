import { useTranslations } from 'next-intl';

import { DataList, type DataListColumn } from '@/components/shared/DataList';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import type { SystemLogFilters, SystemLogRow } from '@/lib/services/system-logs-queries';

import { SystemLogsFilters } from './SystemLogsTable.Filters';
import { SystemLogsTableRow } from './SystemLogsTable.Row';
import { SYSTEM_LOGS_TEMPLATE } from './system-logs.helpers';

type Props = {
  rows: SystemLogRow[];
  filters: SystemLogFilters;
};

export const SystemLogsTable = ({ rows, filters }: Props) => {
  const t = useTranslations('SystemLogs');
  const level = filters.level ?? '';
  const prefix = filters.prefix ?? '';
  const hasFilter = level !== '' || prefix !== '';
  const columns: DataListColumn[] = [
    { label: t('columns.level') },
    { label: t('columns.time') },
    { label: t('columns.prefix') },
    { label: t('columns.message') },
    { label: '' },
  ];

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-6 text-[13px] leading-snug text-[var(--ink)] md:px-8 md:pt-7">
      <div className="mb-4">
        <ListPageHeader title={t('title')} subtitle={t('count', { count: rows.length })} />
      </div>

      <SystemLogsFilters level={level} prefix={prefix} />

      <div data-testid="system-logs-list">
        <DataList
          columns={columns}
          template={SYSTEM_LOGS_TEMPLATE}
          dense
          empty={<p role="status">{hasFilter ? t('emptyFiltered') : t('empty')}</p>}
        >
          {rows.map((row) => (
            <SystemLogsTableRow key={row.id} row={row} />
          ))}
        </DataList>
      </div>
    </div>
  );
};
