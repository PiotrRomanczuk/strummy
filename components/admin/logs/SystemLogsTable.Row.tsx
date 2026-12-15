'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';

import { DataListCell, DataListRow } from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import type { SystemLogRow } from '@/lib/services/system-logs-queries';

import { LEVEL_TONE, SYSTEM_LOGS_TEMPLATE, logDetailBlocks } from './system-logs.helpers';
import { SystemLogsRowDetails } from './SystemLogsTable.Details';

type Props = { row: SystemLogRow };

export const SystemLogsTableRow = ({ row }: Props) => {
  const t = useTranslations('SystemLogs');
  const format = useFormatter();
  const [isOpen, setIsOpen] = useState(false);
  const blocks = logDetailBlocks(row);
  const time = format.dateTime(new Date(row.occurredAt), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Warsaw',
  });
  const toggle = blocks && (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-expanded={isOpen}
      onClick={() => setIsOpen((open) => !open)}
    >
      {t('details')} {isOpen ? '▴' : '▾'}
    </Button>
  );
  const badge = <StatusBadge status={t(`levels.${row.level}`)} tone={LEVEL_TONE[row.level]} />;

  return (
    <div data-testid={`system-log-${row.id}`}>
      <DataListRow
        template={SYSTEM_LOGS_TEMPLATE}
        dense
        mobileSplit
        mobileTrail={
          <>
            {badge}
            {toggle}
          </>
        }
        mobileMeta={`${time} · ${row.prefix}`}
        detail={blocks && isOpen ? <SystemLogsRowDetails blocks={blocks} /> : undefined}
      >
        <DataListCell>{badge}</DataListCell>
        <DataListCell mono>{time}</DataListCell>
        <DataListCell mono>{row.prefix}</DataListCell>
        <div className="min-w-0 break-words text-[13px] text-[var(--ink)]">{row.message}</div>
        <DataListCell align="right">{toggle}</DataListCell>
      </DataListRow>
    </div>
  );
};
