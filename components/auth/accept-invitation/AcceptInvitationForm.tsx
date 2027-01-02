'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FormAlert from '@/components/shared/FormAlert';
import { AuthField } from '@/components/auth/AuthField';
import { AuthHeader } from '@/components/auth/AuthLayout';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { AcceptSteps } from '@/components/auth/accept-invitation/AcceptInvitationForm.Steps';
import {
  CheckingState,
  DeadLinkState,
} from '@/components/auth/accept-invitation/AcceptInvitationForm.States';
import { useAcceptInvitation } from '@/components/auth/accept-invitation/useAcceptInvitation';

/** Design v2 1a–1g: set the password from an invitation link. */
export default function AcceptInvitationForm() {
  const t = useTranslations('Auth');
  const form = useAcceptInvitation();

  if (form.phase === 'loading') return <CheckingState />;
  if (form.phase === 'error') return <DeadLinkState reason={form.deadLinkReason} />;

  return (
    <form onSubmit={form.handleSubmit} noValidate className="flex flex-col gap-5">
      {form.invitee.isStudent && <AcceptSteps />}
      <AuthHeader title={t('acceptTitle')} subtitle={t('acceptSubtitle')} />

      {form.submitError && <FormAlert type="error" message={form.submitError} />}

      {form.invitee.email && (
        <AuthField
          id="email"
          type="email"
          label={t('email')}
          value={form.invitee.email}
          autoComplete="username"
          readOnly
          // A long address ends in an ellipsis instead of being cut off.
          inputClassName="text-ellipsis"
          title={form.invitee.email}
          data-testid="invite-email"
        />
      )}

      <PasswordInput
        id="password"
        label={t('createPassword')}
        value={form.password}
        onChange={(e) => form.changePassword(e.target.value)}
        onBlur={form.touchPassword}
        error={form.passwordError}
        autoComplete="new-password"
        placeholder={t('acceptPasswordPlaceholder')}
        disabled={form.isSubmitting}
        showStrength
      />

      <div className="flex flex-col gap-2">
        <PasswordInput
          id="confirmPassword"
          label={t('confirmPassword')}
          value={form.confirmPassword}
          onChange={(e) => form.changeConfirm(e.target.value)}
          onBlur={form.touchConfirm}
          error={form.confirmError}
          autoComplete="new-password"
          placeholder={t('confirmPassword')}
          disabled={form.isSubmitting}
        />
        {form.isMatch && !form.confirmError && (
          <p className="m-0 text-[12.5px] text-[var(--success)]">✓ {t('acceptMatch')}</p>
        )}
      </div>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={form.isSubmitting}
        disabled={!form.canSubmit}
      >
        {form.isSubmitting ? (
          t('acceptSaving')
        ) : (
          <>
            {t('setPasswordContinue')}
            <ArrowRight aria-hidden="true" />
          </>
        )}
      </Button>

      <p className="m-0 text-center text-[12.5px] text-[var(--ink-3)]">
        {t.rich('acceptPrivacy', {
          link: (chunks) => (
            <Link
              href="/privacy"
              target="_blank"
              className="font-medium text-[var(--gold-ink)] underline underline-offset-2"
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    </form>
  );
}
