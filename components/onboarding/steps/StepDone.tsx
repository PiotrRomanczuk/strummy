'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { OnbHeader } from '../onboarding.shared';

type Props = { firstName?: string };

/**
 * Design v2 1b (student path): a gold tick, the greeting and one way on — to
 * the dashboard. A teacher never lands here: their request leaves the account
 * pending and the wizard shows `OnboardingPending` instead.
 */
export const StepDone = ({ firstName }: Props) => {
  const t = useTranslations('Onboarding');
  const name = firstName?.trim();
  const title = name ? t('done.title', { name }) : t('done.titleNoName');
  const copy = t('done.copyStudent');

  return (
    <div className="flex flex-1 flex-col items-start justify-center pb-8">
      <div
        aria-hidden="true"
        className="mb-4 grid size-[52px] place-items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] font-[family-name:var(--serif)] text-[22px] text-gold-ink"
      >
        ✓
      </div>
      <OnbHeader eyebrow={t('done.eyebrow')} title={title} sub={copy} />

      <Button asChild size="lg" className="mt-1">
        <Link href="/dashboard">{t('done.cta')} →</Link>
      </Button>
    </div>
  );
};
