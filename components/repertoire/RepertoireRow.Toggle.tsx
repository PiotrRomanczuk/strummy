'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

type Props = {
  title: string;
  hasNote: boolean;
  isOpen: boolean;
  onToggle: () => void;
};

/** "Notatki" / "Notatka" button that opens the row editor. */
export const RepertoireRowToggle = ({ title, hasNote, isOpen, onToggle }: Props) => {
  const t = useTranslations('Repertoire');

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      aria-label={t('toggleDetailsAriaLabel', { title })}
      className={cn(
        'ui-tap inline-flex items-center gap-1.5 justify-self-end border-0 bg-transparent px-2 py-1 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.1em]',
        hasNote ? 'text-[var(--gold-2)]' : 'text-[var(--ink-4)]'
      )}
    >
      {hasNote ? t('hasNoteLabel') : t('toggleNotes')}
      <ChevronDown
        className={cn('h-3.5 w-3.5 transition-transform', isOpen && 'rotate-180')}
        aria-hidden="true"
      />
    </button>
  );
};
