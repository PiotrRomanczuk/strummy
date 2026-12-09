'use client';

import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getPasswordRules, getStrengthLevel } from '@/components/auth/accept-invitation.helpers';

/** 8+ chars, letter, digit are required; a special character only helps. */
const OPTIONAL_SPECIAL = /[^A-Za-z0-9]/;

function RuleItem({ isMet, children }: { isMet: boolean; children: React.ReactNode }) {
  return (
    <li
      data-met={isMet}
      className={cn('flex items-center gap-1.5', isMet && 'text-[var(--success)]')}
    >
      <Check className={cn('h-3 w-3', !isMet && 'opacity-0')} strokeWidth={3} aria-hidden="true" />
      {children}
    </li>
  );
}

/** 4-segment meter, level label, "n/3 wymagane" and the checklist (special char optional). */
export function PasswordStrength({ password }: { password: string }) {
  const t = useTranslations('Auth');
  const rules = getPasswordRules(password);
  const metCount = rules.filter((rule) => rule.isMet).length;
  const level = getStrengthLevel(password);
  const isSpecial = OPTIONAL_SPECIAL.test(password);
  return (
    <div className="mt-1" data-testid="password-strength">
      <div className="grid grid-cols-4 gap-1" aria-hidden="true">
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
      <div className="mt-1.5 flex justify-between font-mono text-[11px] text-[var(--ink-4)]">
        <span data-testid="password-strength-label">{t(`strength${level}`)}</span>
        <span data-testid="password-required-count">
          {t('passwordRequiredCount', { count: metCount })}
        </span>
      </div>
      <ul className="m-0 mt-2 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 text-[12.5px] text-[var(--ink-4)]">
        {rules.map((rule) => (
          <RuleItem key={rule.id} isMet={rule.isMet}>
            {t(`reqRule_${rule.id}`)}
          </RuleItem>
        ))}
        <RuleItem isMet={isSpecial}>{t('reqSpecialOptional')}</RuleItem>
      </ul>
    </div>
  );
}
