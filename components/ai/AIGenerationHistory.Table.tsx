'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { SortableTableHead } from '@/components/ui/sortable-table-head';
import { ToneBadge } from '@/components/shared/ToneBadge';
import type { AIGeneration } from '@/types/ai-generation';
import { useSortableTable } from '@/hooks/useSortableTable';
import { formatRelativeDate, getGenerationTone } from './ai-generation.helpers';
import { generationTypeLabel } from './ai-generation.i18n';
import { AIGenerationActions } from './AIGenerationHistory.Actions';
import { AIGenerationSummary } from './AIGenerationHistory.Summary';

interface TableProps {
  generations: AIGeneration[];
  onSelect: (generation: AIGeneration) => void;
  onToggleStar: (id: string) => void;
  onDelete: (id: string) => void;
}

/** Table from `md` up, one card per entry below it. */
export function AIGenerationHistoryTable({
  generations,
  onSelect,
  onToggleStar,
  onDelete,
}: TableProps) {
  const t = useTranslations('AI');
  const locale = useLocale();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const { sortedItems, sortKey, direction, toggleSort } = useSortableTable(generations, {
    getSortValue: (gen, key) => gen[key as keyof AIGeneration] as string,
  });

  const actions = (gen: AIGeneration, className?: string) => (
    <AIGenerationActions
      generation={gen}
      isConfirming={confirmingId === gen.id}
      onToggleStar={onToggleStar}
      onAskDelete={setConfirmingId}
      onCancelDelete={() => setConfirmingId(null)}
      onConfirmDelete={(id) => {
        setConfirmingId(null);
        onDelete(id);
      }}
      className={className}
    />
  );

  return (
    <>
      <Table className="max-md:hidden">
        <TableHeader>
          <TableRow>
            <SortableTableHead
              sortKey="generation_type"
              activeSortKey={sortKey}
              direction={direction}
              onSort={toggleSort}
              className="w-[170px]"
            >
              {t('historyTableColType')}
            </SortableTableHead>
            <TableHead>{t('historyTableColContent')}</TableHead>
            <SortableTableHead
              sortKey="created_at"
              activeSortKey={sortKey}
              direction={direction}
              onSort={toggleSort}
              className="w-[120px]"
            >
              {t('historyTableColDate')}
            </SortableTableHead>
            <TableHead className="w-[210px] text-right">{t('historyTableColActions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedItems.map((gen) => (
            <TableRow key={gen.id} className="cursor-pointer" onClick={() => onSelect(gen)}>
              <TableCell className="align-top pt-3">
                <ToneBadge tone={getGenerationTone(gen.generation_type)}>
                  {generationTypeLabel(gen.generation_type, t)}
                </ToneBadge>
              </TableCell>
              <TableCell className="py-3 whitespace-normal">
                <AIGenerationSummary generation={gen} />
              </TableCell>
              <TableCell className="align-top pt-3.5 text-[13px] text-[var(--ink-3)] whitespace-nowrap">
                {formatRelativeDate(gen.created_at, t, locale)}
              </TableCell>
              <TableCell className="align-top pt-2" onClick={(e) => e.stopPropagation()}>
                {actions(gen, 'justify-end')}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <ul className="space-y-2 p-3 md:hidden">
        {sortedItems.map((gen) => (
          <li
            key={gen.id}
            className="rounded-[12px] border border-[var(--rule)] bg-[var(--card)] p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <ToneBadge tone={getGenerationTone(gen.generation_type)}>
                {generationTypeLabel(gen.generation_type, t)}
              </ToneBadge>
              <span className="text-[13px] text-[var(--ink-3)]">
                {formatRelativeDate(gen.created_at, t, locale)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelect(gen)}
              className="mt-2 block w-full text-left"
            >
              <AIGenerationSummary generation={gen} />
            </button>
            {actions(gen, 'mt-1 justify-end')}
          </li>
        ))}
      </ul>
    </>
  );
}
