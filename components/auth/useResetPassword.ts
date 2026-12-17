'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { getSupabaseBrowserClient } from '@/lib/supabase-browser';
import { ResetPasswordSchema } from '@/schemas/AuthSchema';
import { translateAuthError, translateAuthMessage } from '@/components/auth/auth-messages.helpers';
import { authLogger } from '@/lib/logger';
import { PASSWORD_PENDING_CLEARED } from '@/lib/auth/password-pending';

type Field = 'password' | 'confirmPassword';

/** After a successful change the dashboard opens by itself once this has passed (ms). */
export const REDIRECT_DELAY_MS = 2000;

const logUnknown = (original: string) =>
  authLogger.warn('Unrecognised password-update error shown as the generic message', { original });

/** Opens the dashboard {@link REDIRECT_DELAY_MS} after the password changed. */
function useRedirectOnSuccess(isActive: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!isActive) return;
    const timer = setTimeout(() => router.push('/dashboard'), REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isActive, router]);
}

/** First message per field, only for fields the user has left or tried to submit. */
function collectErrors(
  t: ReturnType<typeof useTranslations>,
  password: string,
  confirmPassword: string,
  touched: Record<Field, boolean>
) {
  const found: Partial<Record<Field, string>> = {};
  const result = ResetPasswordSchema.safeParse({ password, confirmPassword });
  if (result.success) return found;
  for (const issue of result.error.issues) {
    const field = issue.path[0] as Field;
    if (touched[field] && !found[field]) found[field] = translateAuthMessage(t, issue.message);
  }
  return found;
}

/** New + repeated password, per-field messages (after blur or submit), saving, redirect. */
export function useResetPassword(onSuccess?: () => void) {
  const t = useTranslations('Auth');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState<Record<Field, boolean>>({
    password: false,
    confirmPassword: false,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const errors = useMemo(
    () => collectErrors(t, password, confirmPassword, touched),
    [t, password, confirmPassword, touched]
  );

  useRedirectOnSuccess(isSuccess && !onSuccess);

  const submit = async () => {
    setTouched({ password: true, confirmPassword: true });
    if (!ResetPasswordSchema.safeParse({ password, confirmPassword }).success) return;
    setIsSaving(true);
    setError(null);
    const { error: updateError } = await getSupabaseBrowserClient().auth.updateUser({
      password,
      data: PASSWORD_PENDING_CLEARED,
    });
    setIsSaving(false);
    if (updateError) {
      setError(translateAuthError(t, updateError.message, logUnknown, 'resetSaveFailed'));
      return;
    }
    setIsSuccess(true);
    onSuccess?.();
  };

  return {
    password,
    confirmPassword,
    errors,
    error,
    isSaving,
    isSuccess,
    isMatch: confirmPassword.length > 0 && password === confirmPassword,
    changePassword: (value: string) => {
      setPassword(value);
      setError(null);
    },
    changeConfirm: (value: string) => {
      setConfirmPassword(value);
      setError(null);
    },
    touch: (field: Field) => setTouched((prev) => ({ ...prev, [field]: true })),
    submit,
  };
}
