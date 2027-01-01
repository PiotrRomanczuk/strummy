'use client';

import type { FormEvent, RefObject } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { AuthAccent, AuthHeader } from '@/components/auth/AuthLayout';
import { AuthField } from '@/components/auth/AuthField';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/button';
import type { useSignInFields } from '@/components/auth/useSignInFields';

interface SignInFieldsProps {
  formRef: RefObject<HTMLFormElement | null>;
  fields: ReturnType<typeof useSignInFields>;
  isLoading: boolean;
  onSubmit: (e: FormEvent) => void;
}

/** E-mail, password and the submit button; fields lock while a sign-in is running (design 1b). */
export function SignInFields({ formRef, fields, isLoading, onSubmit }: SignInFieldsProps) {
  const t = useTranslations('Auth');
  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <AuthField
        id="email"
        label={t('email')}
        type="email"
        data-testid="signin-email"
        value={fields.email}
        disabled={isLoading}
        onChange={(e) => fields.changeEmail(e.target.value)}
        onBlur={() => fields.touch('email')}
        placeholder={t('emailPlaceholder')}
        autoComplete="email"
        error={fields.errors.email}
      />
      <PasswordInput
        id="password"
        label={t('password')}
        data-testid="signin-password"
        value={fields.password}
        disabled={isLoading}
        onChange={(e) => fields.changePassword(e.target.value)}
        onBlur={() => fields.touch('password')}
        error={fields.errors.password}
        showForgotPassword
      />
      <Button
        type="submit"
        size="lg"
        loading={isLoading}
        data-testid="signin-button"
        className="mt-1 w-full"
      >
        {isLoading ? t('signingIn') : t('signIn')}
        {!isLoading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
      </Button>
    </form>
  );
}

/** Accounts are created by invitation; a stranger can only be pointed at the interest form. */
export function SignInFooter() {
  const t = useTranslations('Auth');
  return (
    <div className="border-t border-[var(--rule)] pt-4 text-center text-[13px] text-[var(--ink-3)]">
      {t('newToStrummy')}{' '}
      <Link
        href="/for-teachers"
        data-testid="signin-for-teachers"
        className="font-medium text-[var(--gold-2)] no-underline hover:text-[var(--ink)] max-md:-my-3.5 max-md:inline-flex max-md:min-h-11 max-md:items-center"
      >
        {t('startStudio')}
      </Link>
    </div>
  );
}

export function SignInHeader() {
  const t = useTranslations('Auth');
  return (
    <AuthHeader
      eyebrow={t('signInEyebrow')}
      title={
        <>
          {t('signInTitle')} <AuthAccent>{t('signInAccent')}</AuthAccent>.
        </>
      }
      subtitle={t('signInSubtitle')}
    />
  );
}
