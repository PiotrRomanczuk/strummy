'use client';

import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { FretboardExplorerApi } from '../useFretboardExplorer';
import { useTheoryChapters } from './useTheoryChapters';

/**
 * Under the scale's formula: the theory chapters that explain this scale on a
 * board, for the student who wants the "why" behind what they play. In-app
 * only (theory courses need an account); hidden when there are none.
 */
export const FretboardTheoryLinks = ({ fb }: { fb: FretboardExplorerApi }) => {
  const t = useTranslations('Fretboard');
  const isEnabled = fb.variant === 'dashboard' && fb.mode === 'scale';
  const chapters = useTheoryChapters(fb.scaleKey, isEnabled);
  if (chapters.length === 0) return null;

  return (
    <div data-testid="fb-theory">
      <div className="font-[family-name:var(--mono)] text-[11px] font-medium tracking-[.14em] text-[var(--ink-4)] uppercase">
        {t('embed.theoryHeading')}
      </div>
      <ul className="mt-2 flex flex-col gap-1.5">
        {chapters.map((c) => (
          <li key={c.lessonId}>
            <Link
              href={`/dashboard/theory/${c.courseId}/${c.lessonId}`}
              data-testid="fb-theory-link"
              className="flex items-start gap-2 text-[13px] leading-snug text-[var(--ink-2)] hover:text-gold-ink"
            >
              <BookOpen size={14} aria-hidden className="mt-0.5 shrink-0 text-[var(--gold-2)]" />
              <span>
                {c.title}
                <span className="block text-[11px] text-[var(--ink-4)]">{c.courseTitle}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
};
