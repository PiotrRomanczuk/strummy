'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table';
import { SortableTableHead } from '@/components/ui/sortable-table-head';
import { useSortableTable } from '@/hooks/useSortableTable';
import type { AIDebugResponse } from '@/types/health';
import { cn } from '@/lib/utils';
import { formatClock, STATUS_BADGE_CLASS } from './service-status.helpers';
import { PanelCard } from './DebugPanelPrimitives';

interface AIGenerationsPanelProps {
  ai: AIDebugResponse;
}

export function AIGenerationsPanel({ ai }: AIGenerationsPanelProps) {
  const t = useTranslations('AdminDebug.ai.generations');
  const locale = useLocale();
  const { recentGenerations } = ai;
  const { sortedItems, sortKey, direction, toggleSort } = useSortableTable(recentGenerations, {
    getSortValue: (gen, key) => gen[key as keyof typeof gen] as string | number,
  });
  const sortProps = {
    activeSortKey: sortKey,
    direction,
    onSort: toggleSort,
    className: 'text-xs h-8',
  };

  return (
    <PanelCard>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t('title')}</h3>
        <Link
          href="/dashboard/ai/history"
          className="text-xs font-medium text-[var(--gold-2)] focus-visible:outline-2 focus-visible:outline-[var(--gold)]"
        >
          {t('history')}
        </Link>
      </div>
      {recentGenerations.length === 0 ? (
        <p className="py-4 text-sm text-[var(--ink-3)]">{t('empty')}</p>
      ) : (
        <Table className="mt-2">
          <TableHeader>
            <TableRow>
              <SortableTableHead sortKey="createdAt" {...sortProps}>
                {t('time')}
              </SortableTableHead>
              <SortableTableHead sortKey="agentId" {...sortProps}>
                {t('agent')}
              </SortableTableHead>
              <SortableTableHead sortKey="model" {...sortProps}>
                {t('model')}
              </SortableTableHead>
              <SortableTableHead sortKey="executionTime" align="right" {...sortProps}>
                {t('duration')}
              </SortableTableHead>
              <SortableTableHead sortKey="success" align="center" {...sortProps}>
                {t('result')}
              </SortableTableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedItems.map((gen) => (
              <TableRow key={gen.id}>
                <TableCell className="py-1.5 font-[family-name:var(--mono)] text-xs">
                  {formatClock(gen.createdAt, locale)}
                </TableCell>
                <TableCell className="max-w-[120px] truncate py-1.5 text-xs">
                  {gen.agentId}
                </TableCell>
                <TableCell
                  title={gen.provider}
                  className="max-w-[100px] truncate py-1.5 font-[family-name:var(--mono)] text-xs"
                >
                  {gen.model}
                </TableCell>
                <TableCell className="py-1.5 text-right font-[family-name:var(--mono)] text-xs">
                  {gen.executionTime} ms
                </TableCell>
                <TableCell className="py-1.5 text-center">
                  <span
                    className={cn(
                      'inline-flex rounded-full border px-2 py-0.5 text-xs font-medium',
                      STATUS_BADGE_CLASS[gen.success ? 'healthy' : 'error']
                    )}
                  >
                    {gen.success ? t('ok') : t('failed')}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </PanelCard>
  );
}
