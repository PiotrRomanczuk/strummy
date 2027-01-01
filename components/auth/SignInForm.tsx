'use client';

import { useRef, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { DEMO_PASSWORD, DEMO_TEACHER_EMAIL } from '@/lib/demo/demo-accounts.constants';
import { AuthWait, DevQuickLogin } from '@/components/auth';
import { SignInFields, SignInFooter, SignInHeader } from '@/components/auth/SignInForm.Fields';
import { SignInAlerts } from '@/components/auth/SignInForm.Alerts';
import { SignInDemo } from '@/components/auth/SignInDemo';
import { urlErrorMessageKey } from '@/components/auth/sign-in.helpers';
import { useSignInAction } from '@/components/auth/useSignInAction';
import { useAutoDemo } from '@/components/auth/useAutoDemo';
import { useSignInFields } from '@/components/auth/useSignInFields';

interface SignInFormProps {
  nextPath: string;
  /** `?demo=true`: skip the form and sign into the demo studio straight away. */
  isDemoEntry: boolean;
  /** `?error=` from the proxy. */
  errorCode: string | null;
}

export function SignInForm({ nextPath, isDemoEntry, errorCode }: SignInFormProps) {
  const t = useTranslations('Auth');
  const formRef = useRef<HTMLFormElement>(null);
  const action = useSignInAction(nextPath);
  const fields = useSignInFields(action.clearError);
  const isDemoRunning = useAutoDemo(isDemoEntry, action.submit);
  const urlKey = urlErrorMessageKey(errorCode);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (fields.validate()) await action.submit(fields.email, fields.password);
  };

  const quickLogin = (email: string, password: string) => {
    fields.fill(email, password);
    void action.submit(email, password);
  };

  const startDemo = () => {
    fields.fill(DEMO_TEACHER_EMAIL, DEMO_PASSWORD);
    setTimeout(() => formRef.current?.requestSubmit(), 100);
  };

  if (isDemoRunning) return <AuthWait title={t('demoOpening')} hint={t('demoOpeningHint')} />;

  return (
    <>
      <SignInHeader />
      <DevQuickLogin disabled={action.isLoading} onLogin={quickLogin} />
      <SignInAlerts
        urlMessage={urlKey ? t(urlKey) : null}
        error={action.error}
        isUnconfirmed={action.isUnconfirmed}
        resendStatus={action.resendStatus}
        isBusy={action.isLoading}
        onResend={() => void action.resend(fields.email)}
      />
      <SignInFields
        formRef={formRef}
        fields={fields}
        isLoading={action.isLoading}
        onSubmit={handleSubmit}
      />
      <SignInDemo isDisabled={action.isLoading} onStart={startDemo} />
      <SignInFooter />
    </>
  );
}
