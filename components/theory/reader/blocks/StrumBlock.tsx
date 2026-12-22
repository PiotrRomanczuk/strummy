'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import type { StrumStroke } from './chapter-blocks.helpers';

interface StrumBlockProps {
  metre: string | null;
  strokes: StrumStroke[];
}

/** "1 & 2 &" under eight slots of 4/4, "1 2 3" under a bar counted in eighths; nothing when the count is unclear. */
function counts(metre: string | null, slots: number, and: string): string[] | null {
  const [beats, unit] = (metre ?? '').split('/').map(Number);
  if (unit === 4 && slots === beats * 2) {
    return Array.from({ length: slots }, (_, i) => (i % 2 === 0 ? String(i / 2 + 1) : and));
  }
  if (unit === 8 && slots === beats) return Array.from({ length: slots }, (_, i) => String(i + 1));
  return null;
}

/** A strumming bar: the hand swings on every slot; a pale arrow is a move that misses the strings. */
export const StrumBlock = ({ metre, strokes }: StrumBlockProps) => {
  const t = useTranslations('Theory');
  const labels = counts(metre, strokes.length, t('blockStrumAnd'));
  const spoken = strokes
    .map((stroke) =>
      stroke.isHit ? t(stroke.direction === 'down' ? 'blockStrumDown' : 'blockStrumUp') : '–'
    )
    .join(' ');

  return (
    <figure
      data-testid="theory-strum"
      className="not-prose my-5 rounded-xl border border-[var(--rule)] bg-[var(--card)] p-3"
    >
      <div
        role="img"
        aria-label={t('blockStrumLabel', { pattern: spoken })}
        className="flex justify-between gap-1"
      >
        {strokes.map((stroke, index) => {
          const Arrow = stroke.direction === 'down' ? ArrowDown : ArrowUp;
          return (
            <span key={index} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <Arrow
                aria-hidden="true"
                data-hit={stroke.isHit}
                className={cn('size-6', stroke.isHit ? 'text-[var(--ink)]' : 'text-[var(--rule)]')}
              />
              {labels && (
                <span className="font-mono text-[10.5px] text-[var(--ink-4)]">{labels[index]}</span>
              )}
            </span>
          );
        })}
      </div>
      {metre && (
        <figcaption className="mt-2 font-mono text-[11px] text-[var(--ink-4)]">{metre}</figcaption>
      )}
    </figure>
  );
};
