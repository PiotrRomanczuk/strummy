'use client';

import { useTranslations } from 'next-intl';
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table';
import { SortableTableHead } from '@/components/ui/sortable-table-head';
import { useSortableTable } from '@/hooks/useSortableTable';
import type { AIDebugResponse } from '@/types/health';
import { Eyebrow, PanelCard, StatTile } from './DebugPanelPrimitives';

interface AIQueuePanelProps {
  ai: AIDebugResponse;
}

interface RateLimitRow {
  role: string;
  maxRequests: number;
}

export function AIQueuePanel({ ai }: AIQueuePanelProps) {
  const t = useTranslations('AdminDebug.ai');
  const roles = useTranslations('Roles');
  const { queue, rateLimits } = ai;
  const rows: RateLimitRow[] = Object.entries(rateLimits.limits).map(([role, cfg]) => ({
    role,
    maxRequests: cfg.maxRequests,
  }));
  const { sortedItems, sortKey, direction, toggleSort } = useSortableTable(rows);
  const sortProps = {
    activeSortKey: sortKey,
    direction,
    onSort: toggleSort,
    className: 'text-xs h-8',
  };

  return (
    <PanelCard>
      <Eyebrow>{t('queue.title')}</Eyebrow>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label={t('queue.active')} value={String(queue.totalActiveRequests)} />
        <StatTile label={t('queue.queued')} value={String(queue.totalQueuedRequests)} />
        <StatTile label={t('queue.perUser')} value={String(queue.config.maxConcurrentPerUser)} />
        <StatTile label={t('queue.buckets')} value={String(rateLimits.activeBuckets)} />
      </div>
      <Table className="mt-3">
        <TableHeader>
          <TableRow>
            <SortableTableHead sortKey="role" {...sortProps}>
              {t('queue.role')}
            </SortableTableHead>
            <SortableTableHead sortKey="maxRequests" align="right" {...sortProps}>
              {t('queue.perMinute')}
            </SortableTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedItems.map((row) => (
            <TableRow key={row.role}>
              <TableCell className="py-1 text-xs">
                {roles.has(row.role) ? roles(row.role) : row.role}
              </TableCell>
              <TableCell className="py-1 text-right font-[family-name:var(--mono)] text-xs">
                {row.maxRequests}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </PanelCard>
  );
}
