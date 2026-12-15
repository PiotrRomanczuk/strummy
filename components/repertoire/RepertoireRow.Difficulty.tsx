'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

const DIFFICULTIES = [1, 2, 3, 4, 5] as const;

type Props = {
  labelId: string;
  value: number | '';
  onChange: (value: number | '') => void;
};

/**
 * Five round 1-5 buttons (design v2 `n-dif`); the chosen one is gold.
 * Pressing the chosen one again clears the rating (#3751).
 */
export const RepertoireRowDifficulty = ({ labelId, value, onChange }: Props) => {
  const t = useTranslations('Repertoire');

  return (
    <div className="grid gap-1.5">
      <span id={labelId} className="text-sm font-medium leading-none">
        {t('difficultyLabel')}
      </span>
      <div role="group" aria-labelledby={labelId} className="flex gap-1">
        {DIFFICULTIES.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(value === n ? '' : n)}
            aria-label={t('setDifficultyAriaLabel', { level: n })}
            aria-pressed={value === n}
            className={cn(
              'ui-tap grid size-7 place-items-center rounded-full border-[1.5px] font-[family-name:var(--mono)] text-xs transition-colors max-md:size-9',
              value === n
                ? 'border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent,#fff)]'
                : 'border-[var(--rule)] text-[var(--ink-3)] hover:border-[var(--gold)]'
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
};
