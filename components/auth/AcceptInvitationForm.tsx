'use client';

import { useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { StrongPasswordSchema } from '@/schemas/AuthSchema';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/button';
import FormAlert from '@/components/shared/FormAlert';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useAuthHashSession } from '@/components/auth/useAuthHashSession';
import { translateAuthMessage } from '@/components/auth/auth-messages.helpers';
import { updateLocaleAction } from '@/app/actions/profile-settings';
import { isAppLocale } from '@/i18n/locales';

// `recovery`: a student who opened the invite but never set a password gets a
// password-set link instead of a second invite (sendUserInvite). It lands here
// because /accept-invitation is already on GoTrue's redirect allowlist.
const EXPECTED_HASH_TYPES = ['invite', 'recovery'] as const;

export default function AcceptInvitationForm() {
  const t = useTranslations('Auth');
  const locale = useLocale();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Shared with ResetPasswordForm — GoTrue hands the session over in the URL
  // fragment for links not initiated with a PKCE challenge. Keeping one
  // implementation is deliberate: this page had the fix and reset-password
  // did not, which is how "Auth session missing!" shipped there.
  const { phase, error: initError } = useAuthHashSession({
    expectedTypes: EXPECTED_HASH_TYPES,
    expiredMessage: t('inviteExpired'),
    invalidMessage: t('inviteInvalid'),
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const passwordResult = StrongPasswordSchema.safeParse(password);
    if (!passwordResult.success) {
      setSubmitError(translateAuthMessage(t, passwordResult.error.issues[0].message));
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError(t('passwordsDontMatch'));
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setSubmitting(false);
      setSubmitError(error.message);
      return;
    }

    // `profiles.locale` defaults to 'en' and outranks the browser language on
    // every dashboard request, so a student invited by a Polish teacher read
    // this page in Polish and then got the whole app in English. Keep the
    // language they just used. A failure here must not block the claim.
    if (isAppLocale(locale)) {
      await updateLocaleAction(locale).catch(() => undefined);
    }

    router.push('/onboarding');
  };

  if (phase === 'loading') {
    return (
      <div className="flex items-center justify-center py-8 text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        {t('verifyingInvite')}
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="text-center text-sm text-muted-foreground">
        <p>{initError}</p>
        <p className="mt-2">{t('inviteAskTeacher')}</p>
        <p className="mt-2">
          {t('inviteSignInPrompt')}{' '}
          <a href="/sign-in" className="text-primary hover:underline">
            {t('inviteSignInLink')}
          </a>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <PasswordInput
        id="password"
        label={t('createPassword')}
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setSubmitError(null);
        }}
        showStrength
        autoComplete="new-password"
      />
      <PasswordInput
        id="confirmPassword"
        label={t('confirmPassword')}
        value={confirmPassword}
        onChange={(e) => {
          setConfirmPassword(e.target.value);
          setSubmitError(null);
        }}
        autoComplete="new-password"
      />
      {submitError && <FormAlert type="error" message={submitError} />}
      <Button
        type="submit"
        disabled={submitting}
        className="w-full h-12 rounded-lg font-bold text-base mt-2"
      >
        {submitting ? t('settingUp') : t('setPasswordContinue')}
        {!submitting && <ArrowRight className="ml-2 h-5 w-5" />}
      </Button>
    </form>
  );
}
