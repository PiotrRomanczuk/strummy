import { useTranslations } from 'next-intl';

import type { SystemLogFilters, SystemLogRow } from '@/lib/services/system-logs-queries';

import { SystemLogsFilters } from './SystemLogsTable.Filters';
import { SystemLogsTableRow } from './SystemLogsTable.Row';

type Props = {
  rows: SystemLogRow[];
  filters: SystemLogFilters;
};

export const SystemLogsTable = ({ rows, filters }: Props) => {
  const t = useTranslations('SystemLogs');
  const level = filters.level ?? '';
  const prefix = filters.prefix ?? '';
  const hasFilter = level !== '' || prefix !== '';

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-6 text-[13px] leading-snug text-[var(--ink)] md:px-8 md:pt-7">
      <div className="mb-4">
        <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
          {t('eyebrow')}
        </div>
        <h1 className="mb-1.5 mt-1 font-[family-name:var(--serif)] text-[28px] font-normal italic tracking-[-0.02em] md:text-[40px]">
          {t('title')}
        </h1>
        <div className="text-[13px] text-[var(--ink-3)]">{t('count', { count: rows.length })}</div>
      </div>

      <SystemLogsFilters level={level} prefix={prefix} />

      {rows.length === 0 ? (
        <div
          role="status"
          className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] px-6 py-5"
        >
          <p className="m-0 text-[14px] text-[var(--ink-3)]">
            {hasFilter ? t('emptyFiltered') : t('empty')}
          </p>
        </div>
      ) : (
        <ul
          data-testid="system-logs-list"
          className="m-0 flex list-none flex-col gap-2 p-0 md:gap-0 md:overflow-hidden md:rounded-[10px] md:border md:border-[var(--rule)] md:bg-[var(--card)]"
        >
          {rows.map((row) => (
            <SystemLogsTableRow key={row.id} row={row} />
          ))}
        </ul>
      )}
    </div>
  );
};
