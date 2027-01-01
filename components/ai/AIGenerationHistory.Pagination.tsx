'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

/** "← Poprzednia / Strona N z M / Następna →" (only when there is more than one page). */
export function AIGenerationPagination({ page, totalPages, onPageChange }: PaginationProps) {
  const t = useTranslations('AI');
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label={t('historyPaginationLabel')}
      className="flex items-center justify-between gap-2 border-t border-[var(--rule)] px-4 py-3"
    >
      <Button
        variant="outline"
        size="sm"
        className="max-md:min-h-11"
        disabled={page === 0}
        onClick={() => onPageChange(page - 1)}
      >
        {t('historyPrevPage')}
      </Button>
      <span className="font-mono text-[12px] text-[var(--ink-4)]" aria-live="polite">
        {t('historyTablePageOf', { page: page + 1, totalPages })}
      </span>
      <Button
        variant="outline"
        size="sm"
        className="max-md:min-h-11"
        disabled={page >= totalPages - 1}
        onClick={() => onPageChange(page + 1)}
      >
        {t('historyNextPage')}
      </Button>
    </nav>
  );
}
