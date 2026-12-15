'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { FretboardPreset } from '@/app/actions/fretboard-presets';
import { cn } from '@/lib/utils';

/** The saved presets as pills: the name opens it, the cross asks to delete it. */
export const FretboardPresetsChips = ({
  presets,
  activeQuery,
  onOpen,
  onAskDelete,
}: {
  presets: FretboardPreset[];
  activeQuery: string;
  onOpen: (preset: FretboardPreset) => void;
  onAskDelete: (preset: FretboardPreset) => void;
}) => {
  const t = useTranslations('Fretboard.presets');
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" data-testid="fb-presets">
      {presets.map((p) => (
        <li
          key={p.id}
          className={cn(
            'inline-flex items-center rounded-full border bg-[var(--card)]',
            p.query === activeQuery ? 'border-[var(--gold-2)]' : 'border-[var(--rule)]'
          )}
        >
          <button
            type="button"
            aria-pressed={p.query === activeQuery}
            onClick={() => onOpen(p)}
            className="min-h-11 pr-1 pl-3 text-[12px] text-[var(--ink-2)] md:min-h-8"
          >
            {p.name}
          </button>
          <button
            type="button"
            aria-label={t('remove', { name: p.name })}
            onClick={() => onAskDelete(p)}
            className="grid min-h-11 min-w-9 place-items-center pr-1 text-[var(--ink-4)] md:min-h-8"
          >
            <X size={12} aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
};
