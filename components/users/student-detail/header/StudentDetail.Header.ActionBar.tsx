import Link from 'next/link';
import { Calendar, Mail } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { isModuleEnabled } from '@/lib/config/modules';
import type { StudentProfile } from '@/lib/services/student-detail-queries';

import { InlineInviteButton } from '../../InlineInviteButton';
import { InviteShadowButton } from '../../InviteShadowButton';

/**
 * Phone: pinned above the app's bottom navigation (4rem + safe area), full width,
 * buttons share the row. The page adds bottom padding for it (`StudentDetail`).
 */
const PHONE_BAR =
  'md:contents max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:z-30 max-md:flex max-md:flex-wrap max-md:gap-2 max-md:border-t max-md:border-[var(--rule)] max-md:bg-[var(--paper)] max-md:px-4 max-md:py-3 max-md:[&>*]:min-w-fit max-md:[&>*]:flex-1';

type Props = {
  profile: StudentProfile;
  isAtRisk: boolean;
  /** Anonymised profile: nothing to invite, re-send or schedule. */
  isAnonymized: boolean;
};

/** Re-send, Message and the one primary action (invite or schedule). Nothing to show: nothing rendered. */
export const HeaderActionBar = async ({ profile, isAtRisk, isAnonymized }: Props) => {
  const t = await getTranslations('Users');
  const canResend =
    !isAnonymized && !profile.isShadow && !profile.hasSignedIn && Boolean(profile.email);
  const hasMessage = !profile.isShadow && Boolean(profile.email);
  const primary = isAnonymized
    ? null
    : profile.isShadow
      ? 'invite'
      : isModuleEnabled('lessons')
        ? 'schedule'
        : null;
  if (!canResend && !hasMessage && !primary) return null;

  return (
    <div data-testid="student-action-bar" className={PHONE_BAR}>
      {canResend && (
        // Already invited but never signed in: re-send. Invite links expire,
        // and without this a student who missed the window had no route back.
        <InlineInviteButton
          userId={profile.id}
          inviteEmail={profile.email ?? ''}
          isResend
          isShortOnPhone
        />
      )}
      {hasMessage && (
        <Button asChild variant="secondary">
          <a href={`mailto:${profile.email}`}>
            <Mail aria-hidden="true" /> {t('detailMessageLabel')}
          </a>
        </Button>
      )}
      {primary === 'invite' && (
        <InviteShadowButton userId={profile.id} defaultEmail={profile.inviteEmail} />
      )}
      {primary === 'schedule' && (
        // Carry the student through so the teacher isn't asked to re-pick the
        // person whose page they're already on (LES-5).
        <Button asChild variant={isAtRisk ? 'destructive' : 'default'}>
          <Link href={`/dashboard/lessons/new?studentId=${encodeURIComponent(profile.id)}`}>
            <Calendar aria-hidden="true" /> {t('detailScheduleLessonLink')}
          </Link>
        </Button>
      )}
    </div>
  );
};
