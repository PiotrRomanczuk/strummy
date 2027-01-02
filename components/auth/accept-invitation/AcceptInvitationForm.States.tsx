'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { AuthWait } from '@/components/auth/AuthWait';

/** Design v2 1b: one sentence while the link token is exchanged. */
export const CheckingState = () => {
  const t = useTranslations('Auth');
  return <AuthWait title={t('verifyingInvite')} />;
};

type DeadLinkProps = { reason: 'expired' | 'invalid' };

/**
 * Design v2 1c: the single message about a bad link (the global hash banner is
 * off on this route). The new link is a password link: it works for an account
 * that has never been opened, so nobody has to ask for another invitation.
 */
export const DeadLinkState = ({ reason }: DeadLinkProps) => {
  const t = useTranslations('Auth');
  return (
    <>
      <div
        data-testid={`invite-${reason}`}
        className="flex flex-col items-center gap-2.5 text-center"
      >
        <div
          aria-hidden="true"
          className="mb-1 grid h-[52px] w-[52px] place-items-center rounded-full border border-[var(--danger)] bg-[var(--danger-tint)] font-[family-name:var(--serif)] text-[22px] text-[var(--danger)]"
        >
          !
        </div>
        <ListPageHeader
          isCentered
          title={reason === 'expired' ? t('acceptDeadExpiredTitle') : t('acceptDeadInvalidTitle')}
          subtitle={t('inviteAskTeacher')}
        />
      </div>
      <Button asChild size="lg" className="w-full">
        <Link href="/forgot-password">{t('inviteNewLink')}</Link>
      </Button>
      <p className="m-0 border-t border-[var(--rule)] pt-4 text-center text-[13px] text-[var(--ink-3)]">
        {t('inviteSignInPrompt')}{' '}
        <Link
          href="/sign-in"
          className="font-medium text-[var(--gold-2)] no-underline hover:text-[var(--ink)]"
        >
          {t('inviteSignInLink')}
        </Link>
      </p>
    </>
  );
};
