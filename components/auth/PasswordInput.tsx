'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AUTH_INPUT, AUTH_LABEL, AuthFieldError } from '@/components/auth/AuthField';
import { PasswordStrength } from '@/components/auth/PasswordInput.Strength';

interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
  error?: string;
  /** Meter + "n/3 wymagane" + checklist; for choosing a new password. */
  showStrength?: boolean;
  /** Muted line under the field while there is no error and no meter yet. */
  hint?: string;
  /** Confirmation tone for `hint` ("Hasła są takie same"). */
  isHintOk?: boolean;
  showForgotPassword?: boolean;
  placeholder?: string;
  className?: string;
  autoComplete?: string;
  disabled?: boolean;
  'data-testid'?: string;
}

function FieldHint({ text, isOk }: { text?: string; isOk: boolean }) {
  if (!text) return null;
  return (
    <p className={cn('m-0 text-[13px]', isOk ? 'text-[var(--success)]' : 'text-[var(--ink-4)]')}>
      {isOk ? '✓ ' : ''}
      {text}
    </p>
  );
}

function ForgotLink() {
  const t = useTranslations('Auth');
  return (
    <Link
      href="/forgot-password"
      className="inline-flex text-[13px] font-medium text-[var(--gold-2)] no-underline hover:text-[var(--ink)] max-md:-my-3 max-md:min-h-11 max-md:items-center"
    >
      {t('forgotPassword')}
    </Link>
  );
}

interface VisibilityToggleProps {
  isShown: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

/** Pokaż / Ukryj button inside the field; the aria-label names the action. */
function VisibilityToggle({ isShown, disabled, onToggle }: VisibilityToggleProps) {
  const t = useTranslations('Auth');
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={isShown}
      aria-label={isShown ? t('hidePassword') : t('showPassword')}
      className="absolute right-1 top-1/2 flex min-h-11 -translate-y-1/2 items-center px-3 font-mono text-[11px] font-medium uppercase tracking-[.08em] text-[var(--ink-3)] hover:text-[var(--ink)] disabled:opacity-50"
    >
      {isShown ? t('acceptHide') : t('acceptShow')}
    </button>
  );
}

type FooterProps = Pick<
  PasswordInputProps,
  'error' | 'hint' | 'isHintOk' | 'value' | 'showStrength'
>;

/** Error, else the strength meter once typing started, else the hint line. */
function FieldFooter({ error, hint, isHintOk = false, value, showStrength }: FooterProps) {
  if (error) return <AuthFieldError message={error} />;
  if (showStrength && value) return <PasswordStrength password={value} />;
  return <FieldHint text={hint} isOk={isHintOk} />;
}

/** The one password field of every account screen: Pokaż/Ukryj, optional strength meter. */
function PasswordInput({
  id,
  label,
  value,
  onChange,
  onBlur,
  error,
  showStrength = false,
  hint,
  isHintOk = false,
  showForgotPassword = false,
  placeholder = '••••••••',
  className,
  autoComplete = 'current-password',
  disabled,
  'data-testid': dataTestId,
}: PasswordInputProps) {
  const [isShown, setIsShown] = React.useState(false);

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-baseline justify-between">
        <Label htmlFor={id} className={AUTH_LABEL}>
          {label}
        </Label>
        {showForgotPassword && <ForgotLink />}
      </div>
      <div className="relative">
        <Input
          id={id}
          name={id}
          type={isShown ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={!!error}
          data-testid={dataTestId}
          className={cn(AUTH_INPUT, 'pr-[76px]')}
        />
        <VisibilityToggle
          isShown={isShown}
          disabled={disabled}
          onToggle={() => setIsShown((shown) => !shown)}
        />
      </div>
      <FieldFooter {...{ error, hint, isHintOk, value }} showStrength={showStrength} />
    </div>
  );
}

export { PasswordInput };
