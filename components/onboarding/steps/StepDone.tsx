'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import type { OnboardingRole } from '@/types/onboarding';
import { OnbHeader } from '../onboarding.shared';

type Props = {
  role: OnboardingRole | null;
  firstName?: string;
};

/** Design v2 1b: a gold tick, the greeting and one way on — to the dashboard. */
export const StepDone = ({ role, firstName }: Props) => {
  const t = useTranslations('Onboarding');
  const name = firstName?.trim();
  const title = name ? t('done.title', { name }) : t('done.titleNoName');
  const copy = t(role === 'teacher' ? 'done.copyTeacher' : 'done.copyStudent');

  return (
    <div className="flex flex-1 flex-col items-start justify-center pb-8">
      <div
        aria-hidden="true"
        className="mb-4 grid size-[52px] place-items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] font-[family-name:var(--serif)] text-[22px] text-gold-ink"
      >
        ✓
      </div>
      <OnbHeader eyebrow={t('done.eyebrow')} title={title} sub={copy} />

      {/* A teacher request leaves the account pending: /dashboard would only
          bounce back to the onboarding "awaiting approval" screen. */}
      {role !== 'teacher' && (
        <Button asChild size="lg" className="mt-1">
          <Link href="/dashboard">{t('done.cta')} →</Link>
        </Button>
      )}
    </div>
  );
};
