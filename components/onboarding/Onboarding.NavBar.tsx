/**
 * Action bar of the onboarding wizard (design v2 1c/1e). Presentational — the
 * parent owns the step machinery. On a phone it sticks to the bottom edge so
 * the button is always in reach; from `lg` up it sits under the step.
 */
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';
import type { SaveErrorKey } from './onboarding.helpers';

type Props = {
  onBack?: () => void;
  onNext: () => void;
  nextLabel: string;
  canNext: boolean;
  isSaving?: boolean;
  error?: SaveErrorKey | null;
  /** One short line beside the button: why it is disabled, or what happens later. */
  hint?: string;
};

/** The account already finished onboarding (another tab): nothing to retry. */
const AlreadyComplete = () => {
  const t = useTranslations('Onboarding');
  return (
    <div
      role="status"
      className="mb-2.5 flex items-start gap-2.5 rounded-[9px] border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3.5 py-[11px] text-[13px] leading-normal text-[var(--ink-2)]"
    >
      <p className="m-0 grow">{t('errors.alreadyComplete')}</p>
      <Link href="/dashboard" className="whitespace-nowrap font-medium text-gold-ink">
        {t('errors.dashboardLink')} →
      </Link>
    </div>
  );
};

export const OnboardingNavBar = ({
  onBack,
  onNext,
  nextLabel,
  canNext,
  isSaving = false,
  error,
  hint,
}: Props) => {
  const t = useTranslations('Onboarding');
  const isFinished = error === 'alreadyComplete';
  const isRetry = Boolean(error) && !isFinished;
  const label = isRetry ? t('nav.retry') : `${nextLabel} →`;

  return (
    <div className="sticky bottom-0 -mx-[18px] mt-auto border-t border-[var(--rule)] bg-[var(--card)] px-[18px] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:static lg:mx-0 lg:px-0 lg:pb-[22px] lg:pt-[18px]">
      {isFinished && <AlreadyComplete />}
      {isRetry && error && (
        <div className="mb-2.5">
          <FormAlert type="error" message={t(`errors.${error}`)} />
        </div>
      )}
      {!isFinished && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {onBack && (
              <Button type="button" variant="ghost" onClick={onBack} disabled={isSaving}>
                ← {t('nav.back')}
              </Button>
            )}
            {hint && <span className="text-[13px] text-[var(--ink-4)]">{hint}</span>}
          </div>
          <Button
            type="button"
            size="lg"
            onClick={onNext}
            disabled={!canNext}
            loading={isSaving}
            className="w-full sm:w-auto"
          >
            {isSaving ? t('nav.saving') : label}
          </Button>
        </div>
      )}
    </div>
  );
};
