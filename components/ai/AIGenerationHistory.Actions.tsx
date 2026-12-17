'use client';

import { useTranslations } from 'next-intl';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AIGeneration } from '@/types/ai-generation';

interface ActionsProps {
  generation: AIGeneration;
  isConfirming: boolean;
  onToggleStar: (id: string) => void;
  onAskDelete: (id: string) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (id: string) => void;
  className?: string;
}

/** Star and "Usuń" in one row, always visible; deleting asks for confirmation in place. */
export function AIGenerationActions({
  generation,
  isConfirming,
  onToggleStar,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
  className,
}: ActionsProps) {
  const t = useTranslations('AI');

  if (isConfirming) {
    return (
      <div className={cn('flex items-center gap-1.5 text-[13px]', className)}>
        <span className="text-[var(--ink-3)]">{t('historyDeleteConfirm')}</span>
        <Button size="sm" variant="destructive" onClick={() => onConfirmDelete(generation.id)}>
          {t('historyDeleteAction')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancelDelete}>
          {t('conversationDeleteCancel')}
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button
        variant="ghost"
        size="icon"
        className="size-9 max-md:size-11"
        aria-label={
          generation.is_starred ? t('historyTableUnstarAriaLabel') : t('historyTableStarAriaLabel')
        }
        aria-pressed={generation.is_starred}
        onClick={() => onToggleStar(generation.id)}
      >
        <Star
          className={cn(
            'size-4',
            generation.is_starred ? 'fill-[var(--gold)] text-[var(--gold)]' : 'text-[var(--ink-4)]'
          )}
        />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-[var(--danger)] hover:text-[var(--danger)] max-md:min-h-11"
        aria-label={t('historyTableDeleteAriaLabel')}
        onClick={() => onAskDelete(generation.id)}
      >
        {t('historyDeleteAction')}
      </Button>
    </div>
  );
}
