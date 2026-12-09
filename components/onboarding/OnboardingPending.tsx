'use client';

import { useTranslations } from 'next-intl';

import { AuthLayout } from '@/components/auth/AuthLayout';

/**
 * Design v2 2d. Shown to an account that asked to teach and is still
 * role-less: right after the wizard saves it, and on every later visit.
 * Onboarding never grants the teacher role itself (see roleUpdate in
 * app/actions/onboarding.ts) — an admin does — so the dashboard keeps sending
 * this account here until then. Sign-out is the plain navigation route,
 * which clears the cookie session (app/auth/signout/route.ts); it must not
 * be prefetched, a GET to it ends the session.
 */
export const OnboardingPending = () => {
  const t = useTranslations('Onboarding.pending');
  return (
    <AuthLayout backHref="/auth/signout" backLabel={t('signOut')} backPrefetch={false}>
      <div data-testid="onboarding-pending">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <div
            aria-hidden="true"
            className="mb-1 grid size-[52px] place-items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] font-[family-name:var(--serif)] text-[22px] text-gold-ink"
          >
            …
          </div>
          <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
            {t('eyebrow')}
          </div>
          <h1 className="m-0 font-[family-name:var(--serif)] text-[26px] font-normal leading-[1.12] tracking-[-0.02em]">
            {t('title')}
          </h1>
          <p className="m-0 max-w-[380px] text-[13.5px] leading-[1.55] text-[var(--ink-3)]">
            {t('body')}
          </p>
        </div>
        <p className="mb-0 mt-5 border-t border-[var(--rule)] pt-4 text-center text-[13px] text-[var(--ink-3)]">
          {t('footer')}
        </p>
      </div>
    </AuthLayout>
  );
};
