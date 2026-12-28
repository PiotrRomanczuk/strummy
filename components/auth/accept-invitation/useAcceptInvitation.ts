'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { StrongPasswordSchema } from '@/schemas/AuthSchema';
import { updateLocaleAction } from '@/app/actions/profile-settings';
import { isAppLocale } from '@/i18n/locales';
import { isPasswordPending, PASSWORD_PENDING_CLEARED } from '@/lib/auth/password-pending';
import { useAuthHashSession } from '@/components/auth/useAuthHashSession';
import { translateAuthMessage } from '@/components/auth/auth-messages.helpers';
import {
  getPasswordRules,
  toInviteUser,
  type InviteUser,
} from '@/components/auth/accept-invitation.helpers';

// `recovery`: a student who opened the invite but never set a password gets a
// password-set link instead of a second invite (sendUserInvite). It lands here
// because /accept-invitation is already on GoTrue's redirect allowlist.
const EXPECTED_HASH_TYPES = ['invite', 'recovery'] as const;
const NO_USER: InviteUser = { email: '', firstName: null };

/** Who the link's session belongs to; read once the session exists. */
function useInvitee(isReady: boolean): InviteUser {
  const [invitee, setInvitee] = useState<InviteUser>(NO_USER);
  useEffect(() => {
    if (!isReady) return;
    let isCancelled = false;
    createClient()
      .auth.getUser()
      .then(({ data }) => !isCancelled && setInvitee(toInviteUser(data.user)))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [isReady]);
  return invitee;
}

/** The two password fields: values, errors shown after blur or submit, match hint. */
function usePasswordFields(onEdit: () => void) {
  const t = useTranslations('Auth');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState({ password: false, confirm: false });

  const result = StrongPasswordSchema.safeParse(password);
  const isMismatch = password !== confirmPassword;
  const passwordError =
    touched.password && !result.success
      ? translateAuthMessage(t, result.error.issues[0].message)
      : undefined;

  return {
    password,
    confirmPassword,
    passwordError,
    confirmError: touched.confirm && isMismatch ? t('passwordsDontMatch') : undefined,
    isMatch: confirmPassword.length > 0 && !isMismatch,
    isValid: result.success && !isMismatch,
    canSubmit: getPasswordRules(password).every((rule) => rule.isMet),
    touchAll: () => setTouched({ password: true, confirm: true }),
    touchPassword: () => setTouched((prev) => ({ ...prev, password: true })),
    touchConfirm: () => setTouched((prev) => ({ ...prev, confirm: true })),
    changePassword: (value: string) => {
      setPassword(value);
      onEdit();
    },
    changeConfirm: (value: string) => {
      setConfirmPassword(value);
      onEdit();
    },
  };
}

/** The session from the link in the mail, an invite or a password link alike. */
function useInviteSession() {
  const t = useTranslations('Auth');
  return useAuthHashSession({
    expectedTypes: EXPECTED_HASH_TYPES,
    expiredMessage: t('inviteExpired'),
    invalidMessage: t('inviteInvalid'),
    // Opened the mail a second time before choosing a password: still signed in.
    canResumeSession: isPasswordPending,
  });
}

/**
 * State and submit of the accept-invitation screen: the session from the link
 * (shared `useAuthHashSession`), who it belongs to, the password fields and the
 * password write. The form component only lays this out.
 */
export function useAcceptInvitation() {
  const t = useTranslations('Auth');
  const locale = useLocale();
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { phase, error: initError } = useInviteSession();
  const invitee = useInvitee(phase === 'ready');
  const fields = usePasswordFields(() => setSubmitError(null));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    fields.touchAll();
    if (!fields.isValid) return;

    setSubmitError(null);
    setIsSubmitting(true);
    const { error } = await createClient().auth.updateUser({
      password: fields.password,
      data: PASSWORD_PENDING_CLEARED,
    });
    if (error) {
      // GoTrue's own text is English; only messages we can translate are shown.
      const translated = translateAuthMessage(t, error.message);
      setSubmitError(translated === error.message ? t('acceptSetFailed') : translated);
      setIsSubmitting(false);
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

  return {
    ...fields,
    phase,
    deadLinkReason: initError === t('inviteExpired') ? ('expired' as const) : ('invalid' as const),
    invitee,
    submitError,
    isSubmitting,
    handleSubmit,
  };
}
