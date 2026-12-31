'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const STEP_KEYS = ['acceptStep1', 'acceptStep2', 'acceptStep3'] as const;

/**
 * Design v2 1a: "1 Hasło · 2 O Tobie · 3 Gotowe" above the title. Setting the
 * password is the only step on this page; the other two are announced because
 * the code continues to `/onboarding`. For students only: nobody else has
 * questions to answer there.
 */
export function AcceptSteps({ current = 0 }: { current?: number }) {
  const t = useTranslations('Auth');
  return (
    <ol
      aria-label={t('acceptStepsLabel')}
      className="m-0 flex list-none gap-1.5 p-0"
      data-testid="accept-steps"
    >
      {STEP_KEYS.map((key, index) => (
        <li
          key={key}
          aria-current={index === current ? 'step' : undefined}
          className={cn(
            'flex-1 border-t-2 border-[var(--rule)] pt-2 font-mono text-[10px] font-medium uppercase tracking-[.1em] text-[var(--ink-4)]',
            index === current && 'border-[var(--gold)] text-[var(--ink)]'
          )}
        >
          {index + 1} {t(key)}
        </li>
      ))}
    </ol>
  );
}
