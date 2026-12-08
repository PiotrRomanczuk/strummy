'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { StrongPasswordSchema } from '@/schemas/AuthSchema';
import { useAuthHashSession } from '@/components/auth/useAuthHashSession';
import { translateAuthMessage } from '@/components/auth/auth-messages.helpers';
import { updateLocaleAction } from '@/app/actions/profile-settings';
import { isAppLocale } from '@/i18n/locales';
import { toInviteUser, type InviteUser } from '@/components/auth/accept-invitation.helpers';
import {
  PasswordField,
  PasswordRules,
  ReadOnlyEmail,
} from '@/components/auth/AcceptInvitationForm.Fields';
import {
  ACCENT,
  CheckingState,
  DeadLinkState,
  EYEBROW,
  FOOT,
  FOOT_LINK,
  TITLE,
} from '@/components/auth/AcceptInvitationForm.States';

// `recovery`: a student who opened the invite but never set a password gets a
// password-set link instead of a second invite (sendUserInvite). It lands here
// because /accept-invitation is already on GoTrue's redirect allowlist.
const EXPECTED_HASH_TYPES = ['invite', 'recovery'] as const;

const NO_USER: InviteUser = { email: '', firstName: null };

export default function AcceptInvitationForm() {
  const t = useTranslations('Auth');
  const locale = useLocale();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [invitee, setInvitee] = useState<InviteUser>(NO_USER);

  // Shared with ResetPasswordForm — GoTrue hands the session over in the URL
  // fragment for links not initiated with a PKCE challenge. Keeping one
  // implementation is deliberate: this page had the fix and reset-password
  // did not, which is how "Auth session missing!" shipped there.
  const { phase, error: initError } = useAuthHashSession({
    expectedTypes: EXPECTED_HASH_TYPES,
    expiredMessage: t('inviteExpired'),
    invalidMessage: t('inviteInvalid'),
  });

  // The session exists once the phase is `ready`: read who it belongs to.
  useEffect(() => {
    if (phase !== 'ready') return;
    let isCancelled = false;
    createClient()
      .auth.getUser()
      .then(({ data }) => !isCancelled && setInvitee(toInviteUser(data.user)))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [phase]);

  const isMismatch = confirmPassword.length > 0 && password !== confirmPassword;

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

    setIsSubmitting(true);
    const { error } = await createClient().auth.updateUser({ password });

    if (error) {
      setIsSubmitting(false);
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

  if (phase === 'loading') return <CheckingState />;
  if (phase === 'error') {
    return <DeadLinkState reason={initError === t('inviteExpired') ? 'expired' : 'invalid'} />;
  }

  const name = invitee.firstName;
  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className={EYEBROW}>{t('acceptEyebrow')}</div>
      <h1 className={TITLE}>
        {name
          ? t.rich('acceptWelcomeName', { name, em: (c) => <em className={ACCENT}>{c}</em> })
          : t('acceptWelcome')}
      </h1>
      <p className="mb-[22px] text-sm leading-[1.55] text-[var(--ink-3)]">{t('acceptIntro')}</p>

      {invitee.email && <ReadOnlyEmail email={invitee.email} />}

      <PasswordField
        id="password"
        label={t('acceptPasswordLabel')}
        value={password}
        isDisabled={isSubmitting}
        onChange={(v) => {
          setPassword(v);
          setSubmitError(null);
        }}
      >
        <PasswordRules password={password} />
      </PasswordField>

      <PasswordField
        id="confirmPassword"
        label={t('confirmPassword')}
        value={confirmPassword}
        isDisabled={isSubmitting}
        hasError={isMismatch || submitError === t('passwordsDontMatch')}
        onChange={(v) => {
          setConfirmPassword(v);
          setSubmitError(null);
        }}
      >
        {isMismatch ? (
          <p role="alert" className="mt-[7px] text-[12.5px] text-[var(--danger)]">
            {t('acceptMismatch')}
          </p>
        ) : (
          confirmPassword && (
            <p className="mt-[7px] text-[12.5px] text-[var(--success)]">{t('acceptMatch')}</p>
          )
        )}
      </PasswordField>

      {submitError && submitError !== t('passwordsDontMatch') && (
        <p role="alert" className="mb-3 text-[13px] text-[var(--danger)]">
          {submitError}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="mt-5 flex min-h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-[var(--ink)] px-4 text-[14.5px] font-medium text-[var(--paper)] disabled:bg-[var(--ink-4)]"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('acceptSaving')}
          </>
        ) : (
          <>
            {t('setPasswordContinue')}
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      <div className={FOOT}>
        <span>
          {t('acceptHaveAccount')}{' '}
          <a href="/sign-in" className={FOOT_LINK}>
            {t('inviteSignInLink')}
          </a>
        </span>
        <span>
          {t('acceptNotYou')}{' '}
          <a href="mailto:p.romanczuk@gmail.com" className={FOOT_LINK}>
            {t('acceptWriteTeacher')}
          </a>
        </span>
      </div>
    </form>
  );
}
