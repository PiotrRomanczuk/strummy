'use client';

import { useTranslations } from 'next-intl';
import { DataList, DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import type { DataListColumn } from '@/components/shared/DataList';
import type { AIDebugResponse } from '@/types/health';
import { Eyebrow, PanelCard, StatTile } from './DebugPanelPrimitives';

interface AIQueuePanelProps {
  ai: AIDebugResponse;
}

/** Role, requests per minute. */
const TEMPLATE = 'minmax(0, 1fr) 120px';

export function AIQueuePanel({ ai }: AIQueuePanelProps) {
  const t = useTranslations('AdminDebug.ai');
  const roles = useTranslations('Roles');
  const { queue, rateLimits } = ai;
  const rows = Object.entries(rateLimits.limits).map(([role, cfg]) => ({
    role,
    label: roles.has(role) ? roles(role) : role,
    maxRequests: cfg.maxRequests,
  }));
  const columns: DataListColumn[] = [
    { label: t('queue.role') },
    { label: t('queue.perMinute'), align: 'right' },
  ];

  return (
    <div className="min-w-0 space-y-3">
      <PanelCard>
        <Eyebrow>{t('queue.title')}</Eyebrow>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label={t('queue.active')} value={String(queue.totalActiveRequests)} />
          <StatTile label={t('queue.queued')} value={String(queue.totalQueuedRequests)} />
          <StatTile label={t('queue.perUser')} value={String(queue.config.maxConcurrentPerUser)} />
          <StatTile label={t('queue.buckets')} value={String(rateLimits.activeBuckets)} />
        </div>
      </PanelCard>
      <DataList columns={columns} template={TEMPLATE} dense>
        {rows.map((row) => (
          <DataListRow
            key={row.role}
            template={TEMPLATE}
            dense
            mobileSplit
            mobileTrail={
              <span className="font-[family-name:var(--mono)] text-xs">{row.maxRequests}</span>
            }
          >
            <DataListTitle>{row.label}</DataListTitle>
            <DataListCell align="right" mono>
              {row.maxRequests}
            </DataListCell>
          </DataListRow>
        ))}
      </DataList>
    </div>
  );
}
