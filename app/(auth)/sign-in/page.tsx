'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AuthLayout, AuthWait, DbConnectionIndicator } from '@/components/auth';
import { SignInForm } from '@/components/auth/SignInForm';
import { useSignInSession } from '@/components/auth/useSignInSession';
import { postLoginPath } from '@/lib/auth/post-login-redirect';

export default function SignInPage() {
  const t = useTranslations('Auth');
  const searchParams = useSearchParams();
  // Return to the page that bounced an expired or missing session here.
  const nextPath = postLoginPath(searchParams.get('redirect'));
  const isChecking = useSignInSession(nextPath);

  return (
    <AuthLayout headerSlot={<DbConnectionIndicator />}>
      {isChecking ? (
        <AuthWait title={t('loading')} />
      ) : (
        <SignInForm
          nextPath={nextPath}
          isDemoEntry={searchParams.get('demo') === 'true'}
          errorCode={searchParams.get('error')}
        />
      )}
    </AuthLayout>
  );
}
