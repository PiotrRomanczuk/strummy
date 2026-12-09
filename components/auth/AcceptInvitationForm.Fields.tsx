'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getPasswordRules, getStrengthLevel } from '@/components/auth/accept-invitation.helpers';

const LABEL =
  'mb-1.5 block font-mono text-[10px] font-medium uppercase tracking-[.12em] text-[var(--ink-4)]';
const BOX =
  'flex min-h-[46px] w-full items-center gap-2 rounded-lg border border-[var(--rule)] px-3.5 text-sm';

type PasswordFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  isDisabled: boolean;
  hasError?: boolean;
  children?: React.ReactNode;
};

/** Password box with its own Pokaż/Ukryj toggle; hint content goes in `children`. */
export const PasswordField = ({
  id,
  label,
  value,
  onChange,
  isDisabled,
  hasError = false,
  children,
}: PasswordFieldProps) => {
  const t = useTranslations('Auth');
  const [isShown, setIsShown] = useState(false);
  return (
    <div className="mb-3.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={isShown ? 'text' : 'password'}
          value={value}
          readOnly={isDisabled}
          autoComplete="new-password"
          aria-invalid={hasError}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            'min-h-[46px] w-full rounded-lg border border-[var(--rule)] bg-[var(--paper)] py-3 pl-3.5 pr-[72px] text-sm text-[var(--ink)] focus-visible:!border-[var(--gold)] focus-visible:!bg-white focus-visible:!shadow-[0_0_0_3px_var(--gold-tint)] focus-visible:!outline-none',
            isDisabled && '!bg-[var(--ivory)] text-[var(--ink-3)]',
            hasError &&
              '!border-[var(--danger)] !bg-white !shadow-[0_0_0_3px_var(--danger-tint)] focus-visible:!border-[var(--danger)] focus-visible:!shadow-[0_0_0_3px_var(--danger-tint)]'
          )}
        />
        {!isDisabled && (
          <button
            type="button"
            onClick={() => setIsShown((shown) => !shown)}
            aria-pressed={isShown}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-[11px] font-medium uppercase tracking-[.08em] text-[var(--ink-4)] hover:text-[var(--ink)]"
          >
            {isShown ? t('acceptHide') : t('acceptShow')}
          </button>
        )}
      </div>
      {children}
    </div>
  );
};

export const ReadOnlyEmail = ({ email }: { email: string }) => {
  const t = useTranslations('Auth');
  return (
    <div className="mb-3.5">
      <span className={LABEL}>{t('email')}</span>
      <div className={cn(BOX, 'bg-[var(--ivory)] text-[var(--ink-3)]')} data-testid="invite-email">
        <span className="min-w-0 flex-1 truncate">{email}</span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-[.08em] text-[var(--ink-4)]">
          {t('acceptLogin')}
        </span>
      </div>
    </div>
  );
};

/** 4-segment meter + live checklist for the three `StrongPasswordSchema` rules. */
export const PasswordRules = ({ password }: { password: string }) => {
  const t = useTranslations('Auth');
  const level = getStrengthLevel(password);
  return (
    <>
      <div className="my-2 grid grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <i
            key={segment}
            className={cn(
              'h-[3px] rounded-sm bg-[var(--rule)]',
              segment <= level && (level === 4 ? 'bg-[var(--success)]' : 'bg-[var(--gold)]')
            )}
          />
        ))}
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-3.5 gap-y-1.5 p-0 text-[12.5px] text-[var(--ink-4)]">
        {getPasswordRules(password).map((rule) => (
          <li
            key={rule.id}
            data-met={rule.isMet}
            className={cn('flex items-center gap-1.5', rule.isMet && 'text-[var(--ink-2)]')}
          >
            <span
              className={cn(
                'grid h-3.5 w-3.5 place-items-center rounded-full border border-[var(--rule)]',
                rule.isMet && 'border-[var(--success)] bg-[var(--success)] text-white'
              )}
            >
              {rule.isMet && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
            </span>
            {t(`acceptRule_${rule.id}`)}
          </li>
        ))}
      </ul>
    </>
  );
};
