'use client';

import { useTranslations } from 'next-intl';

import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { ChordShape } from '@/lib/music-theory/chord-shape';
import type { NextChord } from '@/lib/services/chord-map';

import { useChordMapText } from './useChordMapText';

type Props = {
  next: NextChord[];
  focus: ChordShape | null;
  isStaff: boolean;
  onFocus: (shape: ChordShape | null) => void;
  className?: string;
};

/** How many rows of the ranking to show; the tail is rarely worth a shape. */
export const NEXT_ROWS = 6;

/** The ranking: which one new shape opens the most songs. A row shows its songs. */
export function ChordMapNext({ next, focus, isStaff, onFocus, className }: Props) {
  const t = useChordMapText(isStaff);
  const tPlain = useTranslations('ChordMap');
  const rows = next.slice(0, NEXT_ROWS);
  const top = rows[0]?.songs.length ?? 1;

  return (
    <Card className={`gap-3 px-4 py-4 sm:px-5 ${className ?? ''}`}>
      <div className="flex flex-col gap-0.5">
        <h2 className="m-0 text-sm font-semibold">{tPlain('nextTitle')}</h2>
        <p className="text-xs text-[var(--ink-4)]">{t('nextHint')}</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--ink-3)]">{tPlain('nextEmpty')}</p>
      ) : (
        <ul className="flex flex-col border-t border-[var(--rule)]">
          {rows.map((row) => {
            const isFocused = row.shape === focus;
            return (
              <li key={row.shape}>
                <button
                  type="button"
                  aria-pressed={isFocused}
                  onClick={() => onFocus(isFocused ? null : row.shape)}
                  className={`grid w-full grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[var(--rule)] px-1.5 py-2.5 text-left hover:bg-[var(--rule-2)] focus-visible:outline-2 focus-visible:outline-[var(--gold)] ${isFocused ? 'bg-[var(--gold-tint)] shadow-[inset_2px_0_0_var(--gold)]' : ''}`}
                >
                  <span className="font-[family-name:var(--mono)] text-sm">{row.shape}</span>
                  <Progress
                    aria-hidden="true"
                    value={(row.songs.length / top) * 100}
                    className="h-[3px] rounded-none bg-[var(--rule)] [&>div]:bg-[var(--gold)]"
                  />
                  <span className="font-[family-name:var(--mono)] text-xs tabular-nums">
                    {tPlain('nextGain', { count: row.songs.length })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
