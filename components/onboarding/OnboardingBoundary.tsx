'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';

/** Design v2 1d: a red mark, what happened in one sentence, retry and sign out. */
const OnboardingLoadError = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations('Onboarding.boundary');
  return (
    <div className="grid min-h-dvh place-items-center bg-[var(--ivory)] p-6 text-[var(--ink)]">
      <div
        role="alert"
        className="flex w-full max-w-[460px] flex-col items-center gap-2.5 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-6 py-11 text-center"
      >
        <div
          aria-hidden="true"
          className="mb-1 grid size-[52px] place-items-center rounded-full border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] font-[family-name:var(--serif)] text-[22px] text-[var(--danger)]"
        >
          !
        </div>
        <h2 className="m-0 font-[family-name:var(--serif)] text-xl font-normal tracking-[-0.01em]">
          {t('title')}
        </h2>
        <p className="m-0 max-w-[380px] text-[13.5px] leading-relaxed text-[var(--ink-3)]">
          {t('body')}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={onRetry}>
            {t('retry')}
          </Button>
          {/* Plain navigation: app/auth/signout/route.ts clears the cookie session. */}
          <Button asChild variant="ghost">
            <a href="/auth/signout">{t('signOut')}</a>
          </Button>
        </div>
      </div>
    </div>
  );
};

type Props = { children: ReactNode };
type State = { hasError: boolean };

/**
 * Error boundary of the onboarding page. A render failure shows a Polish
 * "could not load" card with retry (re-renders the wizard) and sign-out;
 * the underlying error goes to the log, not to the student.
 */
export class OnboardingBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('[OnboardingBoundary] Caught error', error, {
      componentStack: info.componentStack ?? undefined,
    });
  }

  private retry = () => this.setState({ hasError: false });

  render() {
    if (this.state.hasError) return <OnboardingLoadError onRetry={this.retry} />;
    return this.props.children;
  }
}
