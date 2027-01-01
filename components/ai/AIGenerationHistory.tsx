'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { AIGeneration } from '@/types/ai-generation';
import { useAIGenerationHistory } from './useAIGenerationHistory';
import { AIGenerationHistoryFilters } from './AIGenerationHistory.Filters';
import { AIGenerationHistoryTable } from './AIGenerationHistory.Table';
import { AIGenerationHistoryDetail } from './AIGenerationHistory.Detail';
import { AIGenerationPagination } from './AIGenerationHistory.Pagination';

export function AIGenerationHistory() {
  const t = useTranslations('AI');
  const history = useAIGenerationHistory();
  const { filters, generations, isLoading } = history;
  const [selected, setSelected] = useState<AIGeneration | null>(null);

  const isEmpty = !isLoading && !history.error && generations.length === 0;

  return (
    <div className="space-y-3">
      <AIGenerationHistoryFilters
        typeFilter={filters.generationType}
        isStarred={filters.isStarred}
        search={filters.search}
        onTypeChange={history.setTypeFilter}
        onStarredChange={history.setStarredFilter}
        onSearchChange={history.setSearchFilter}
      />

      {history.actionError && (
        <p role="alert" className="text-[13px] text-[var(--danger)]">
          {t(history.actionError === 'star' ? 'historyStarError' : 'historyDeleteError')}
        </p>
      )}

      {history.error && !isLoading && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-lg border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_8%,var(--card))] p-3 text-sm"
        >
          <span className="grow text-[var(--ink)]">{t('historyLoadError')}</span>
          <Button variant="outline" size="sm" onClick={history.reload}>
            {t('streamingRetryButton')}
          </Button>
        </div>
      )}

      {(isLoading || isEmpty) && (
        <div
          data-testid="ai-history-state-card"
          className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]"
        >
          {isLoading && (
            <div className="space-y-2 p-3" data-testid="ai-history-skeleton" aria-busy="true">
              {[0, 1, 2, 3].map((row) => (
                <Skeleton key={row} className="h-11 w-full" />
              ))}
            </div>
          )}

          {isEmpty && !history.hasActiveFilters && (
            <div className="space-y-1 px-4 py-10 text-center">
              <h2 className="font-serif text-[18px] text-[var(--ink)]">{t('historyEmptyTitle')}</h2>
              <p className="text-[13px] text-[var(--ink-3)]">{t('historyEmptyHint')}</p>
              <Button variant="outline" size="sm" asChild className="mt-3">
                <Link href="/dashboard/ai">{t('historyEmptyAction')}</Link>
              </Button>
            </div>
          )}

          {isEmpty && history.hasActiveFilters && (
            <p className="px-4 py-10 text-center text-[13.5px] text-[var(--ink-3)]">
              {t('historyTableEmpty')}{' '}
              <button
                type="button"
                onClick={history.clearFilters}
                className="text-[var(--gold-2)] underline underline-offset-2"
              >
                {t('historyClearFilters')}
              </button>
            </p>
          )}
        </div>
      )}

      {!isLoading && generations.length > 0 && (
        <>
          <AIGenerationHistoryTable
            generations={generations}
            onSelect={setSelected}
            onToggleStar={history.handleToggleStar}
            onDelete={history.handleDelete}
          />
          <AIGenerationPagination
            page={filters.page ?? 0}
            totalPages={history.totalPages}
            onPageChange={history.setPage}
          />
        </>
      )}

      <AIGenerationHistoryDetail
        generation={selected}
        isOpen={!!selected}
        error={history.actionError === 'star' ? t('historyStarError') : undefined}
        onClose={() => setSelected(null)}
        onToggleStar={async (id) => {
          if (!(await history.handleToggleStar(id))) return;
          setSelected((prev) =>
            prev?.id === id ? { ...prev, is_starred: !prev.is_starred } : prev
          );
        }}
        onDelete={(id) => {
          history.handleDelete(id);
          setSelected(null);
        }}
      />
    </div>
  );
}
