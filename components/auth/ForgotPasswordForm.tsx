'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { AuthField } from './AuthField';
import FormAlert from '@/components/shared/FormAlert';
import { AuthAccent, AuthHeader } from './AuthLayout';
import { ForgotPasswordSent } from './ForgotPasswordForm.Sent';
import { useForgotPassword } from './useForgotPassword';

interface ForgotPasswordFormProps {
  onSuccess?: () => void;
}

export default function ForgotPasswordForm({ onSuccess }: ForgotPasswordFormProps) {
  const t = useTranslations('Auth');
  const form = useForgotPassword(onSuccess);

  if (form.success) {
    return (
      <ForgotPasswordSent
        email={form.email}
        isResending={form.loading}
        onResend={form.resend}
        error={form.error}
        onChangeEmail={form.editEmail}
      />
    );
  }

  return (
    <form onSubmit={form.submit} className="flex flex-col gap-5">
      <AuthHeader
        eyebrow={t('forgotEyebrow')}
        title={
          <>
            {t('forgotTitle')} <AuthAccent>{t('forgotAccent')}</AuthAccent>?
          </>
        }
        subtitle={t('forgotSubtitle')}
      />
      {form.error && <FormAlert type="error" message={form.error} />}
      <AuthField
        id="email"
        label={t('email')}
        type="email"
        value={form.email}
        onChange={form.changeEmail}
        onBlur={form.touch}
        required
        readOnly={form.loading}
        placeholder={t('emailPlaceholder')}
        error={form.fieldError ?? undefined}
      />
      <Button type="submit" size="lg" className="w-full" loading={form.loading}>
        {form.loading ? t('sending') : t('sendResetLink')}
      </Button>
    </form>
  );
}
