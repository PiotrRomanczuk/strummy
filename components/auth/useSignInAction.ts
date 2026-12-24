'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { signIn, resendVerificationEmail } from '@/app/auth/actions';
import { translateAuthError } from '@/components/auth/auth-messages.helpers';
import { answerOrError } from '@/components/auth/auth-request.helpers';
import { authLogger } from '@/lib/logger';

const logUnknown = (original: string) =>
  authLogger.warn('Unrecognised sign-in error shown as the generic message', { original });

/** Submitting credentials: busy flag, the server's error, resend-confirmation state. */
export function useSignInAction(nextPath: string) {
  const t = useTranslations('Auth');
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isUnconfirmed, setIsUnconfirmed] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);

  const submit = async (email: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    setIsUnconfirmed(false);
    setResendStatus(null);
    const result = await answerOrError(signIn(email, password));
    setIsLoading(false);
    if (result.error) {
      setError(translateAuthError(t, result.error, logUnknown));
      setIsUnconfirmed('emailNotConfirmed' in result && !!result.emailNotConfirmed);
      return false;
    }
    if ('success' in result && result.success) {
      router.refresh();
      router.push(nextPath);
    }
    return true;
  };

  const resend = async (email: string) => {
    setIsLoading(true);
    setResendStatus(null);
    const result = await answerOrError(resendVerificationEmail(email));
    setIsLoading(false);
    setResendStatus(
      result.error ? translateAuthError(t, result.error, logUnknown) : t('confirmationSent')
    );
  };

  return {
    isLoading,
    error,
    isUnconfirmed,
    resendStatus,
    clearError: () => setError(null),
    submit,
    resend,
  };
}
