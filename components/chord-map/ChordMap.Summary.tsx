'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

import { useChordMapText } from './useChordMapText';

type Props = {
  playable: number;
  total: number;
  knownCount: number;
  /** The viewer clicked tiles away from what the lessons say. */
  isChanged: boolean;
  isStaff: boolean;
  onReset: () => void;
  className?: string;
};

/** The headline: songs playable today, out of the catalogue, with a thin meter. */
export function ChordMapSummary({
  playable,
  total,
  knownCount,
  isChanged,
  isStaff,
  onReset,
  className,
}: Props) {
  const t = useChordMapText(isStaff);
  const tPlain = useTranslations('ChordMap');
  const format = useFormatter();
  const ratio = total > 0 ? playable / total : 0;
  const share = format.number(ratio, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <section className={`flex flex-col gap-3 ${className ?? ''}`} aria-live="polite">
      <Card className="gap-3 px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-[family-name:var(--serif)] text-[40px] font-normal leading-none tabular-nums sm:text-[52px]">
            {format.number(playable)}
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-[var(--ink)]">
              {t('playableLabel', { count: playable })}
            </span>
            <span className="text-sm tabular-nums text-[var(--ink-3)]">
              {t('summaryLine', { known: knownCount, total })}
            </span>
          </div>
        </div>
        <Progress
          value={ratio * 100}
          aria-label={tPlain('shareLine', { share })}
          className="h-[3px] rounded-none bg-[var(--rule)] [&>div]:bg-[var(--gold)]"
        />
        <p className="font-[family-name:var(--mono)] text-xs tabular-nums text-[var(--ink-4)]">
          {tPlain('shareLine', { share })}
        </p>
      </Card>
      {isChanged && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3 py-2 text-sm text-[var(--ink-2)]"
        >
          <span>{t('whatIf')}</span>
          <Button type="button" variant="secondary" size="sm" onClick={onReset}>
            {t('reset')}
          </Button>
        </div>
      )}
    </section>
  );
}
