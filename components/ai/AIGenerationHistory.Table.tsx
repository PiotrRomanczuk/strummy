'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  DataList,
  DataListActionCell,
  DataListCell,
  DataListRow,
  type DataListColumn,
} from '@/components/shared/DataList';
import { ToneBadge } from '@/components/shared/ToneBadge';
import { Button } from '@/components/ui/button';
import type { AIGeneration } from '@/types/ai-generation';
import { useSortableTable } from '@/hooks/useSortableTable';
import {
  AI_HISTORY_TEMPLATE,
  formatRelativeDate,
  getGenerationTone,
} from './ai-generation.helpers';
import { generationTypeLabel } from './ai-generation.i18n';
import { AIGenerationActions } from './AIGenerationHistory.Actions';
import { AIGenerationSummary } from './AIGenerationHistory.Summary';

interface TableProps {
  generations: AIGeneration[];
  onSelect: (generation: AIGeneration) => void;
  onToggleStar: (id: string) => void;
  onDelete: (id: string) => void;
}

/** DataList: columns from `md` up, a collapsed row (summary, badge · date, actions) below it. */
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

  const sortable = (key: string, label: string): DataListColumn => ({
    label,
    sort: { direction: sortKey === key ? direction : null, onSort: () => toggleSort(key) },
  });
  const columns: DataListColumn[] = [
    sortable('generation_type', t('historyTableColType')),
    { label: t('historyTableColContent') },
    sortable('created_at', t('historyTableColDate')),
    { label: t('historyTableColActions'), align: 'right' },
  ];

  return (
    <DataList columns={columns} template={AI_HISTORY_TEMPLATE}>
      {sortedItems.map((gen) => {
        const badge = (
          <ToneBadge tone={getGenerationTone(gen.generation_type)}>
            {generationTypeLabel(gen.generation_type, t)}
          </ToneBadge>
        );
        const date = formatRelativeDate(gen.created_at, t, locale);
        return (
          <DataListRow
            key={gen.id}
            template={AI_HISTORY_TEMPLATE}
            testId="ai-history-row"
            mobileMeta={
              <span className="flex items-center gap-2">
                {badge}
                {date}
              </span>
            }
          >
            <DataListCell>{badge}</DataListCell>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onSelect(gen)}
              className="h-auto min-w-0 justify-start whitespace-normal p-0 text-left font-normal hover:bg-transparent"
            >
              <AIGenerationSummary generation={gen} />
            </Button>
            <DataListCell>{date}</DataListCell>
            <DataListActionCell>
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
                className="justify-end"
              />
            </DataListActionCell>
          </DataListRow>
        );
      })}
    </DataList>
  );
}
