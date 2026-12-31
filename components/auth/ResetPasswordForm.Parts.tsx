'use client';

import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { AuthNotice } from '@/components/auth/AuthNotice';
import { PasswordInput } from '@/components/auth/PasswordInput';
import type { useResetPassword } from '@/components/auth/useResetPassword';

/** Design 2e: tick, "Hasło zmienione", and a button for those who do not want to wait 2 s. */
export function ResetSuccess({ nextPath }: { nextPath: string }) {
  const t = useTranslations('Auth');
  const router = useRouter();
  return (
    <>
      <AuthNotice tone="success" title={t('resetSuccess')} message={t('redirecting')} />
      <Button
        type="button"
        variant="secondary"
        size="lg"
        className="w-full"
        onClick={() => router.push(nextPath)}
      >
        {t('goToDashboardNow')}
      </Button>
    </>
  );
}

interface ResetFieldsProps {
  form: ReturnType<typeof useResetPassword>;
  onSubmit: (e: FormEvent) => void;
}

/** New password (with meter) + repeat, locked while saving (design 2a, 2d, 2g). */
export function ResetFields({ form, onSubmit }: ResetFieldsProps) {
  const t = useTranslations('Auth');
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <PasswordInput
        id="newPassword"
        label={t('newPassword')}
        value={form.password}
        onChange={(e) => form.changePassword(e.target.value)}
        onBlur={() => form.touch('password')}
        error={form.errors.password}
        placeholder={t('enterNewPassword')}
        hint={t('passwordHint')}
        autoComplete="new-password"
        disabled={form.isSaving}
        showStrength
      />
      <PasswordInput
        id="confirmPassword"
        label={t('confirmPassword')}
        value={form.confirmPassword}
        onChange={(e) => form.changeConfirm(e.target.value)}
        onBlur={() => form.touch('confirmPassword')}
        error={form.errors.confirmPassword}
        placeholder={t('confirmNewPassword')}
        hint={form.isMatch ? t('acceptMatch') : undefined}
        isHintOk={form.isMatch}
        autoComplete="new-password"
        disabled={form.isSaving}
      />
      <Button type="submit" size="lg" className="mt-1 w-full" loading={form.isSaving}>
        {form.isSaving ? t('resetting') : t('resetPasswordButton')}
      </Button>
    </form>
  );
}
