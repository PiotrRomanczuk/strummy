'use client';

import type { FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import FormAlert from '@/components/shared/FormAlert';
import { AuthHeader, AuthWait } from '@/components/auth';
import { ResetFields, ResetSuccess } from '@/components/auth/ResetPasswordForm.Parts';
import { ResetPasswordLinkError } from '@/components/auth/ResetPasswordForm.LinkError';
import { useAuthHashSession } from '@/components/auth/useAuthHashSession';
import { hasRecoveryLinkSession } from '@/lib/auth/browser-session';
import { useResetPassword } from '@/components/auth/useResetPassword';

const EXPECTED_HASH_TYPES = ['recovery'] as const;

interface ResetPasswordFormProps {
  onSuccess?: () => void;
}

export default function ResetPasswordForm({ onSuccess }: ResetPasswordFormProps) {
  const t = useTranslations('Auth');
  const form = useResetPassword(onSuccess);

  // Recovery links arrive with the session in the URL fragment, which never
  // reaches the server. Without consuming it here, updateUser() fails with
  // "Auth session missing!" — a message that tells the user nothing.
  const { phase, error: sessionError } = useAuthHashSession({
    expectedTypes: EXPECTED_HASH_TYPES,
    expiredMessage: t('resetExpired'),
    invalidMessage: t('resetInvalid'),
    // The mail opened again, after its first click signed the person in here.
    canResumeSession: hasRecoveryLinkSession,
  });

  if (form.isSuccess) return <ResetSuccess nextPath={form.nextPath} />;
  // The form stays hidden until the link is known to work (design 2b): a form
  // that cannot succeed should not be fillable, and a spinner is cheap.
  if (phase === 'loading') return <AuthWait title={t('checkingLink')} />;
  if (phase === 'error') {
    return <ResetPasswordLinkError message={sessionError ?? t('resetInvalid')} />;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void form.submit();
  };

  return (
    <>
      <AuthHeader
        eyebrow={t('forgotEyebrow')}
        title={t('resetPageTitle')}
        subtitle={t('resetPageSubtitle')}
      />
      {form.error && <FormAlert type="error" message={form.error} />}
      <ResetFields form={form} onSubmit={handleSubmit} />
    </>
  );
}
