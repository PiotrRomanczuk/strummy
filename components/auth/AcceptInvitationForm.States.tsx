'use client';

import { useTranslations } from 'next-intl';
import { Hourglass, Loader2, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

export const EYEBROW =
  'mb-2 font-mono text-[11px] font-medium uppercase tracking-[.14em] text-[var(--ink-4)]';
export const TITLE =
  'mb-2.5 font-[family-name:var(--serif)] text-[28px] font-normal leading-[1.08] tracking-[-0.02em] sm:text-[33px]';
export const ACCENT = 'italic text-[var(--gold-2)]';
export const FOOT =
  'mt-[22px] flex flex-wrap justify-between gap-3 border-t border-[var(--rule)] pt-4 text-[12.5px] text-[var(--ink-4)]';
export const FOOT_LINK = 'font-medium text-[var(--gold-2)] hover:text-[var(--ink)]';

/** Design 1d: spinner + two skeleton fields while the link token is exchanged. */
export const CheckingState = () => {
  const t = useTranslations('Auth');
  return (
    <div role="status" aria-live="polite">
      <div className={EYEBROW}>{t('acceptEyebrow')}</div>
      <div className="flex items-center gap-3 pb-1.5 pt-[18px] text-sm text-[var(--ink-3)]">
        <Loader2 className="h-[22px] w-[22px] animate-spin text-[var(--gold-2)]" />
        {t('verifyingInvite')}
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="mt-3 h-[46px] animate-pulse rounded-lg bg-[var(--rule-2)]" />
      ))}
    </div>
  );
};

type DeadLinkProps = { reason: 'expired' | 'invalid' };

/** Design 1g (expired) / 1i (invalid). "Request a new link" ships with #2786. */
export const DeadLinkState = ({ reason }: DeadLinkProps) => {
  const t = useTranslations('Auth');
  const isExpired = reason === 'expired';
  const Icon = isExpired ? Hourglass : TriangleAlert;
  return (
    <div data-testid={`invite-${reason}`}>
      <div
        className={cn(
          'mb-[18px] grid h-[60px] w-[60px] place-items-center rounded-full border',
          isExpired
            ? 'border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[var(--gold-2)]'
            : 'border-[var(--danger)]/30 bg-[var(--danger-tint)] text-[var(--danger)]'
        )}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className={TITLE}>
        {isExpired
          ? t.rich('inviteExpiredTitle', { em: (c) => <em className={ACCENT}>{c}</em> })
          : t('inviteInvalidTitle')}
      </h2>
      <p className="mb-[22px] text-sm leading-[1.55] text-[var(--ink-3)]">
        {isExpired ? t('inviteExpiredBody') : t('inviteInvalidBody')}
      </p>
      <a
        href="/sign-in"
        className="flex min-h-[46px] w-full items-center justify-center rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3.5 text-[13.5px] font-medium text-[var(--ink-2)] hover:bg-[var(--paper)]"
      >
        {t('inviteHavePassword')}
      </a>
      <p className={FOOT}>{t('inviteAskTeacher')}</p>
    </div>
  );
};
