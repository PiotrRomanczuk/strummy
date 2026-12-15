'use client';

import { useTranslations } from 'next-intl';
import { AuthLayout, ForgotPasswordForm } from '@/components/auth';

export default function ForgotPasswordPage() {
  const t = useTranslations('Auth');
  return (
    <AuthLayout backHref="/sign-in" backLabel={t('backToSignInTop')}>
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
