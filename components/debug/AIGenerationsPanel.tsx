'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { DataList, DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import type { DataListColumn } from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { AIDebugResponse } from '@/types/health';
import { formatClock } from './service-status.helpers';

interface AIGenerationsPanelProps {
  ai: AIDebugResponse;
}

/** Agent, time, model, duration, result. */
const TEMPLATE = 'minmax(0, 1.2fr) 90px minmax(0, 1fr) 90px 90px';

export function AIGenerationsPanel({ ai }: AIGenerationsPanelProps) {
  const t = useTranslations('AdminDebug.ai.generations');
  const locale = useLocale();
  const columns: DataListColumn[] = [
    { label: t('agent') },
    { label: t('time') },
    { label: t('model') },
    { label: t('duration'), align: 'right' },
    { label: t('result'), align: 'center' },
  ];

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t('title')}</h3>
        <Link
          href="/dashboard/ai/history"
          className="text-xs font-medium text-[var(--gold-2)] focus-visible:outline-2 focus-visible:outline-[var(--gold)]"
        >
          {t('history')}
        </Link>
      </div>
      <DataList columns={columns} template={TEMPLATE} dense empty={t('empty')}>
        {ai.recentGenerations.map((gen) => {
          const time = formatClock(gen.createdAt, locale);
          const result = (
            <StatusBadge
              status={gen.success ? t('ok') : t('failed')}
              tone={gen.success ? 'ok' : 'danger'}
            />
          );
          return (
            <DataListRow
              key={gen.id}
              template={TEMPLATE}
              dense
              mobileSplit
              mobileTrail={result}
              mobileMeta={`${time} · ${gen.model} · ${gen.executionTime} ms`}
            >
              <DataListTitle>{gen.agentId}</DataListTitle>
              <DataListCell mono>{time}</DataListCell>
              <DataListCell mono>
                <span title={gen.provider}>{gen.model}</span>
              </DataListCell>
              <DataListCell align="right" mono>
                {gen.executionTime} ms
              </DataListCell>
              <DataListCell align="center">{result}</DataListCell>
            </DataListRow>
          );
        })}
      </DataList>
    </div>
  );
}
