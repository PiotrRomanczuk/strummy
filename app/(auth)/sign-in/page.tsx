'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AuthLayout, AuthWait, DbConnectionIndicator } from '@/components/auth';
import { SignInForm } from '@/components/auth/SignInForm';
import { urlErrorMessageKey } from '@/components/auth/sign-in.helpers';
import { useSignInSession } from '@/components/auth/useSignInSession';
import { postLoginPath } from '@/lib/auth/post-login-redirect';

export default function SignInPage() {
  const t = useTranslations('Auth');
  const searchParams = useSearchParams();
  // Return to the page that bounced an expired or missing session here.
  const nextPath = postLoginPath(searchParams.get('redirect'));
  const errorCode = searchParams.get('error');
  const isChecking = useSignInSession(nextPath, urlErrorMessageKey(errorCode) !== null);

  return (
    <AuthLayout headerSlot={<DbConnectionIndicator />}>
      {isChecking ? (
        <AuthWait title={t('loading')} />
      ) : (
        <SignInForm
          nextPath={nextPath}
          isDemoEntry={searchParams.get('demo') === 'true'}
          errorCode={errorCode}
        />
      )}
    </AuthLayout>
  );
}
