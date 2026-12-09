'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { SystemLogRow } from '@/lib/services/system-logs-queries';

import { LEVEL_CLASS, logDetailBlocks } from './system-logs.helpers';
import { SystemLogsRowDetails } from './SystemLogsTable.Details';

const MONO = 'font-[family-name:var(--mono)]';

const LogTimestamp = ({ iso }: { iso: string }) => {
  const format = useFormatter();
  return (
    <span className={cn(MONO, 'ml-auto text-[11px] text-[var(--ink-4)] md:ml-0')}>
      {format.dateTime(new Date(iso), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone: 'Europe/Warsaw',
      })}
    </span>
  );
};

type Props = { row: SystemLogRow };

export const SystemLogsTableRow = ({ row }: Props) => {
  const t = useTranslations('SystemLogs');
  const [isOpen, setIsOpen] = useState(false);
  const blocks = logDetailBlocks(row);

  return (
    <li
      data-testid={`system-log-${row.id}`}
      className="overflow-hidden rounded-[10px] border border-[var(--rule)] bg-[var(--card)] md:rounded-none md:border-0 md:border-t md:first:border-t-0"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 md:flex-nowrap md:px-[22px]">
        <span
          className={cn(
            MONO,
            'min-w-[88px] text-[11px] uppercase tracking-[.1em]',
            LEVEL_CLASS[row.level]
          )}
        >
          {t(`levels.${row.level}`)}
        </span>
        <LogTimestamp iso={row.occurredAt} />
        <span
          className={cn(
            MONO,
            'w-full break-all text-[11px] text-[var(--ink-3)] md:w-auto md:max-w-[220px]'
          )}
        >
          {row.prefix}
        </span>
        <span className="w-full text-[13px] text-[var(--ink)] md:w-auto md:flex-1">
          {row.message}
        </span>
        {blocks && (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((open) => !open)}
            className={cn(
              MONO,
              'min-h-11 text-[11px] uppercase tracking-[.1em] text-[var(--gold-2)] md:ml-auto md:min-h-0'
            )}
          >
            {t('details')} {isOpen ? '▴' : '▾'}
          </button>
        )}
      </div>
      {blocks && isOpen && <SystemLogsRowDetails blocks={blocks} />}
    </li>
  );
};
