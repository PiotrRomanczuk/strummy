'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { resetPassword } from '@/app/auth/actions';
import { ForgotPasswordSchema } from '@/schemas/AuthSchema';
import { translateAuthError, translateAuthMessage } from '@/components/auth/auth-messages.helpers';
import { answerOrError } from '@/components/auth/auth-request.helpers';
import { authLogger } from '@/lib/logger';

const logUnknown = (original: string) =>
  authLogger.warn('Unrecognised reset-request error shown as the generic message', { original });

/** E-mail field, request + resend of the reset link, success switch. */
export function useForgotPassword(onSuccess?: () => void) {
  const t = useTranslations('Auth');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [touched, setTouched] = useState(false);

  const parsed = ForgotPasswordSchema.safeParse({ email });
  const fieldError =
    touched && !parsed.success
      ? translateAuthMessage(t, parsed.error.issues[0]?.message || 'Invalid email')
      : null;

  const request = async () => {
    setLoading(true);
    const result = await answerOrError(resetPassword(email));
    setLoading(false);
    setError(result.error ? translateAuthError(t, result.error, logUnknown) : null);
    return !result.error;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!parsed.success) return;
    setSuccess(false);
    if (await request()) {
      setSuccess(true);
      onSuccess?.();
    }
  };

  return {
    email,
    loading,
    error,
    success,
    fieldError,
    changeEmail: (e: ChangeEvent<HTMLInputElement>) => {
      setEmail(e.target.value);
      setError(null);
    },
    touch: () => setTouched(true),
    submit,
    resend: async () => {
      await request();
    },
    editEmail: () => setSuccess(false),
  };
}
