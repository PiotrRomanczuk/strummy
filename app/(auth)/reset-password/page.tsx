import { getTranslations } from 'next-intl/server';

import { AuthLayout, ResetPasswordForm } from '@/components/auth';

/**
 * Last step of the reset flow, in the same account layout as sign-in and
 * forgot-password. The form draws its own header per state (checking the link,
 * the form, a dead link, success), so the page only supplies the layout.
 */
export default async function ResetPasswordPage() {
  const t = await getTranslations('Auth');
  return (
    <AuthLayout backHref="/sign-in" backLabel={t('backToSignInTop')}>
      <ResetPasswordForm />
    </AuthLayout>
  );
}
