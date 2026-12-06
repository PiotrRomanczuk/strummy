'use client';

import { useTranslations } from 'next-intl';

import { OnbHeader } from './onboarding.shared';

/**
 * Shown to an account that asked to teach and is still role-less. Onboarding
 * never grants the teacher role itself (see roleUpdate in
 * app/actions/onboarding.ts) — an admin does — so the dashboard keeps sending
 * this account here until then. Sign-out is the plain navigation route,
 * which clears the cookie session (app/auth/signout/route.ts).
 */
export const OnboardingPending = () => {
  const t = useTranslations('Onboarding.pending');
  return (
    <div className="ui-onb-page">
      <div className="ui-onb-shell">
        <div className="ui-onb-content col-span-full max-w-2xl" data-testid="onboarding-pending">
          <OnbHeader eyebrow={t('eyebrow')} title={t('title')} sub={t('body')} />
          <a
            href="/auth/signout"
            className="ui-onb-primary self-start rounded-lg bg-[var(--ink)] px-6 py-3 text-sm font-medium text-[var(--paper)] no-underline"
          >
            {t('signOut')}
          </a>
        </div>
      </div>
    </div>
  );
};
