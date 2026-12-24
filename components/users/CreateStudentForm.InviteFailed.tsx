'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { sendUserInvite } from '@/app/dashboard/actions';
import { Button } from '@/components/ui/button';

/**
 * The student was saved but POST /api/users reported `inviteSent: false`.
 * Before this the form redirected exactly as on success, so the teacher
 * believed the invite was on its way. Retry re-sends through the same action
 * the profile's "Resend invite" uses; success continues to the profile.
 */
export const CreateStudentFormInviteFailed = ({ studentId }: { studentId: string }) => {
  const t = useTranslations('Users');
  const router = useRouter();
  const [hasRetryFailed, setHasRetryFailed] = useState(false);
  const [isRetrying, startRetry] = useTransition();
  const profileHref = `/dashboard/users/${studentId}`;

  const retry = () => {
    setHasRetryFailed(false);
    startRetry(async () => {
      try {
        await sendUserInvite(studentId);
        router.push(profileHref);
      } catch {
        // Next strips the text of a thrown error in production: show our own.
        setHasRetryFailed(true);
      }
    });
  };

  return (
    <div
      role="alert"
      data-testid="create-student-invite-failed"
      className="flex flex-col gap-3 rounded-lg border border-[var(--gold-dim)] bg-[var(--gold-tint)] p-4 text-sm text-[var(--ink)]"
    >
      <p className="m-0 font-medium">{t('createInviteFailedTitle')}</p>
      <p className="m-0 text-[var(--ink-3)]">{t('createInviteFailedBody')}</p>
      {hasRetryFailed && <p className="m-0 text-[var(--danger)]">{t('createInviteRetryFailed')}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" onClick={retry} disabled={isRetrying}>
          {isRetrying ? t('createInviteRetrying') : t('createInviteRetry')}
        </Button>
        <Link
          href={profileHref}
          className="inline-flex min-h-11 items-center text-[var(--gold-2)] underline-offset-2 hover:underline md:min-h-0"
        >
          {t('createInviteOpenProfile')}
        </Link>
      </div>
    </div>
  );
};
