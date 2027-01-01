'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

interface CheckBlockProps {
  question: string;
  answer: string;
}

/** A question the reader answers for themselves; the answer shows on request and nothing is recorded. */
export const CheckBlock = ({ question, answer }: CheckBlockProps) => {
  const t = useTranslations('Theory');
  const [isShown, setIsShown] = useState(false);

  return (
    <aside
      data-testid="theory-check"
      aria-label={t('blockCheckTitle')}
      className="not-prose my-5 flex flex-col gap-3 rounded-xl border border-[var(--gold)]/50 bg-[var(--gold-tint)] p-4"
    >
      <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--gold-ink)]">
        {t('blockCheckTitle')}
      </span>
      <p className="m-0 whitespace-pre-line font-serif text-lg leading-snug text-[var(--ink)]">
        {question}
      </p>
      <div aria-live="polite">
        {isShown ? (
          <p className="m-0 whitespace-pre-line text-[15px] leading-relaxed text-[var(--ink-2)]">
            {answer}
          </p>
        ) : (
          <Button type="button" variant="outline" onClick={() => setIsShown(true)}>
            {t('blockCheckReveal')}
          </Button>
        )}
      </div>
    </aside>
  );
};
