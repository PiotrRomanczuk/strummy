'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { OnboardingRole } from '@/types/onboarding';
import { OnbHeader } from '../onboarding.shared';

/**
 * "I teach" is a REQUEST, not a grant: saving it files a teacher request and
 * leaves the account pending until an admin gives it the teacher role (see
 * roleUpdate in app/actions/onboarding.ts). The tile copy says so up front.
 */
const ROLES: OnboardingRole[] = ['student', 'teacher'];

type Props = {
  role: OnboardingRole | null;
  onSelect: (role: OnboardingRole) => void;
};

const FOCUS =
  'outline-none transition-colors focus-visible:border-[var(--gold)] focus-visible:ring-[3px] focus-visible:ring-[var(--gold-tint)]';

/** Design v2 2a: two large tiles side by side (stacked on a phone) and a warning that the role is final. */
export const StepRole = ({ role, onSelect }: Props) => {
  const t = useTranslations('Onboarding.role');
  return (
    <div>
      <OnbHeader
        eyebrow={t('eyebrow')}
        title={
          <>
            {t('title')} <em className="italic text-[var(--gold-2)]">Strummy</em>?
          </>
        }
        sub={t('sub')}
      />
      <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
        {ROLES.map((key) => {
          const isActive = role === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => onSelect(key)}
              className={cn(
                'rounded-xl border bg-[var(--card)] p-5 text-left hover:border-[var(--gold)] active:scale-[0.99]',
                FOCUS,
                isActive
                  ? 'border-[var(--gold)] bg-[var(--gold-tint)] shadow-[inset_0_0_0_1px_var(--gold)]'
                  : 'border-[var(--rule)]'
              )}
            >
              <span className="mb-1 block font-[family-name:var(--serif)] text-[20px] font-normal text-[var(--ink)]">
                {t(`${key}Title`)}
              </span>
              <span className="block text-[13px] leading-[1.45] text-[var(--ink-3)]">
                {t(`${key}Sub`)}
              </span>
            </button>
          );
        })}
      </div>
      <p
        role="note"
        className="mt-4 rounded-[9px] border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-[11px] text-[13px] leading-normal text-[var(--ink-2)]"
      >
        {t('warning')}
      </p>
    </div>
  );
};
