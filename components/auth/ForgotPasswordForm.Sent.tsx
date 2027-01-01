'use client';

import { useTranslations } from 'next-intl';
import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';
import { formatCooldown, useResendCooldown } from '@/components/auth/useResendCooldown';

type Props = {
  email: string;
  isResending: boolean;
  onResend: () => void;
  onChangeEmail: () => void;
  /** Error from the last resend, shown under the actions. */
  error?: string | null;
};

const EYEBROW = 'font-mono text-[11px] uppercase tracking-[.14em] text-[var(--ink-4)]';

/** Numbered "Co dalej" list: open the mail, click the link, set the password. */
function NextSteps() {
  const t = useTranslations('Auth');
  const steps = [
    t.rich('step1', { b: (chunks) => <strong className="font-medium">{chunks}</strong> }),
    t.rich('step2', { em: (chunks) => <em className="not-italic">{chunks}</em> }),
    t('step3'),
  ];
  return (
    <div>
      <div className={EYEBROW}>{t('whatNext')}</div>
      <ol className="m-0 mt-3.5 grid list-none gap-2.5 p-0 text-[13.5px] text-[var(--ink-2)]">
        {steps.map((step, index) => (
          <li key={index} className="relative pl-8 leading-[22px]">
            <span
              aria-hidden="true"
              className="absolute left-0 top-0 grid h-[22px] w-[22px] place-items-center rounded-full bg-[var(--gold-tint)] font-mono text-[11px] font-semibold text-[var(--gold-ink,var(--gold-2))]"
            >
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Resend button: locked while sending and for 60 s after each send (design 1d). */
function ResendButton({ isResending, onResend }: Pick<Props, 'isResending' | 'onResend'>) {
  const t = useTranslations('Auth');
  const cooldown = useResendCooldown();
  const label = isResending
    ? t('sendingShort')
    : cooldown.isLocked
      ? t('resendLinkIn', { time: formatCooldown(cooldown.remaining) })
      : t('resendLink');
  return (
    <Button
      type="button"
      variant="secondary"
      size="lg"
      className="px-3 text-[13px] sm:min-w-0 sm:flex-1"
      disabled={isResending || cooldown.isLocked}
      onClick={() => {
        cooldown.restart();
        onResend();
      }}
      data-testid="forgot-resend"
    >
      {label}
    </Button>
  );
}

/** Design 1c/1d: "Sprawdź skrzynkę" with the numbered next steps and a resend that unlocks after 60 s. */
export function ForgotPasswordSent({ email, isResending, onResend, onChangeEmail, error }: Props) {
  const t = useTranslations('Auth');
  return (
    <div role="status" className="flex flex-col gap-4" data-testid="forgot-sent">
      <div>
        <div className={`${EYEBROW} mb-1.5`}>{t('forgotEyebrow')}</div>
        <h1 className="m-0 mb-2 font-[family-name:var(--serif)] text-[26px] font-normal leading-[1.12] tracking-[-0.02em] sm:text-[30px]">
          {t('checkInbox')}
        </h1>
        <p className="m-0 text-[13.5px] text-[var(--ink-3)]">{t('sentTo')}</p>
      </div>
      <div className="break-all rounded-[10px] border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-3 font-mono text-[13px]">
        {email}
      </div>
      <NextSteps />
      <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="px-3 text-[13px] sm:min-w-0 sm:flex-1"
          onClick={onChangeEmail}
        >
          {t('useDifferentEmail')}
        </Button>
        <ResendButton isResending={isResending} onResend={onResend} />
      </div>
      {error && <FormAlert type="error" message={error} />}
      <p className="m-0 text-[13px] text-[var(--ink-3)]">
        {t.rich('notSeeing', {
          b: (chunks) => <strong className="font-medium text-[var(--ink-2)]">{chunks}</strong>,
        })}
      </p>
    </div>
  );
}
