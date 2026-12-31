'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { updateLocaleAction } from '@/app/actions/profile-settings';
import { isAppLocale } from '@/i18n/locales';
import { getSupabaseBrowserClient } from '@/lib/supabase-browser';
import { ResetPasswordSchema } from '@/schemas/AuthSchema';
import { TIMED_OUT, withTimeout } from '@/components/auth/useAuthHashSession';
import { translateAuthError, translateAuthMessage } from '@/components/auth/auth-messages.helpers';
import { authLogger } from '@/lib/logger';
import { isPasswordPending, PASSWORD_PENDING_CLEARED } from '@/lib/auth/password-pending';

type Field = 'password' | 'confirmPassword';

/** After a successful change the next page opens by itself once this has passed (ms). */
export const REDIRECT_DELAY_MS = 2000;

const logUnknown = (original: string) =>
  authLogger.warn('Unrecognised password-update error shown as the generic message', { original });

/** Opens `path` {@link REDIRECT_DELAY_MS} after the password changed. */
function useRedirectOnSuccess(isActive: boolean, path: string) {
  const router = useRouter();
  useEffect(() => {
    if (!isActive) return;
    const timer = setTimeout(() => router.push(path), REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isActive, path, router]);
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

/** Whether this is the first password of an invited account; a failed or stalled check counts as no. */
async function isChoosingFirstPassword(): Promise<boolean> {
  try {
    const result = await withTimeout(getSupabaseBrowserClient().auth.getUser());
    return result !== TIMED_OUT && isPasswordPending(result.data.user);
  } catch {
    return false;
  }
}

/** New + repeated password, per-field messages (after blur or submit), saving, redirect. */
export function useResetPassword(onSuccess?: () => void) {
  const t = useTranslations('Auth');
  const locale = useLocale();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState<Record<Field, boolean>>({
    password: false,
    confirmPassword: false,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  // Onboarding asks an invited student about their level, once; it sends
  // everybody else on to the dashboard.
  const [nextPath, setNextPath] = useState<'/dashboard' | '/onboarding'>('/dashboard');

  const errors = useMemo(
    () => collectErrors(t, password, confirmPassword, touched),
    [t, password, confirmPassword, touched]
  );

  useRedirectOnSuccess(isSuccess && !onSuccess, nextPath);

  const submit = async () => {
    setTouched({ password: true, confirmPassword: true });
    if (!ResetPasswordSchema.safeParse({ password, confirmPassword }).success) return;
    setIsSaving(true);
    setError(null);
    const isFirstPassword = await isChoosingFirstPassword();
    const { error: updateError } = await getSupabaseBrowserClient().auth.updateUser({
      password,
      data: PASSWORD_PENDING_CLEARED,
    });
    // As on the invitation page: a new profile says 'en' until somebody chooses.
    // An older account keeps the language it already has.
    if (!updateError && isFirstPassword && isAppLocale(locale)) {
      await updateLocaleAction(locale).catch(() => undefined);
    }
    setIsSaving(false);
    if (updateError) {
      setError(translateAuthError(t, updateError.message, logUnknown, 'resetSaveFailed'));
      return;
    }
    if (isFirstPassword) setNextPath('/onboarding');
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
    nextPath,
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
