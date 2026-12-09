'use client';

import { useTranslations } from 'next-intl';
import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';

interface SignInAlertsProps {
  /** Message for a known `?error=` code (account disabled, profile missing). */
  urlMessage: string | null;
  error: string | null;
  isUnconfirmed: boolean;
  resendStatus: string | null;
  isBusy: boolean;
  onResend: () => void;
}

/**
 * Everything the server or the proxy has to say, above the fields (design 1c, 1d, 1f).
 * A failed attempt replaces the `?error=` notice; "e-mail not confirmed" is a
 * gold notice with a resend button, anything else a red alert.
 */
export function SignInAlerts({
  urlMessage,
  error,
  isUnconfirmed,
  resendStatus,
  isBusy,
  onResend,
}: SignInAlertsProps) {
  const t = useTranslations('Auth');
  if (!error && !urlMessage) return null;
  return (
    <div className="flex flex-col gap-3" data-testid="signin-alerts">
      {error ? (
        <FormAlert type={isUnconfirmed ? 'warning' : 'error'} message={error} />
      ) : (
        <FormAlert type="warning" message={urlMessage ?? ''} />
      )}
      {isUnconfirmed && (
        <Button type="button" variant="secondary" size="lg" disabled={isBusy} onClick={onResend}>
          {t('resendConfirmation')}
        </Button>
      )}
      {resendStatus && <FormAlert type="info" message={resendStatus} />}
    </div>
  );
}
