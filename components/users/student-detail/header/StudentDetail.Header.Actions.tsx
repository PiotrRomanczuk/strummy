import Link from 'next/link';
import { Calendar, Mail } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { isAnonymizedProfile } from '@/lib/auth/account-deletion.constants';
import { isModuleEnabled } from '@/lib/config/modules';
import type { StudentProfile } from '@/lib/services/student-detail-queries';

import { InlineInviteButton } from '../../InlineInviteButton';
import { InviteShadowButton } from '../../InviteShadowButton';
import { HeaderMore } from './StudentDetail.Header.More';

type Props = {
  profile: StudentProfile;
  isAtRisk: boolean;
  /** Staff viewer (admin or teacher). Without it the header shows no actions at all. */
  canEdit?: boolean;
  /** Admin, or a teacher who teaches this student (#1178). */
  canEditProfile?: boolean;
  /** Admin: the sign-in account page. */
  canSeeAccount?: boolean;
  /** Anonymised profile: nothing to invite or schedule. */
  isAnonymized?: boolean;
};

/**
 * Header actions (design v2 1a / 1e): one primary action, "Message" beside it
 * when there is an address, the rest in the "More" menu. A profile without an
 * account gets "Invite to Strummy" as the primary action instead of scheduling.
 */
export const HeaderActions = async ({
  profile,
  isAtRisk,
  canEdit = false,
  canEditProfile = false,
  canSeeAccount = false,
  isAnonymized = false,
}: Props) => {
  if (!canEdit) return null;
  const t = await getTranslations('Users');
  const canResend =
    !isAnonymized && !profile.isShadow && !profile.hasSignedIn && Boolean(profile.email);

  return (
    // On a phone the buttons keep their text (`min-w-fit`) and wrap onto the next
    // line instead of squeezing into one row; each row then fills the width.
    <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:[&>*]:min-w-fit max-md:[&>*]:grow">
      <HeaderMore
        studentId={profile.id}
        isShadow={profile.isShadow}
        isAnonymized={isAnonymizedProfile(profile.id, profile.email)}
        canEditProfile={canEditProfile}
        canSeeAccount={canSeeAccount}
        isArchived={profile.studentStatus === 'archived'}
      />
      {canResend && (
        // Already invited but never signed in: re-send. Invite links expire,
        // and without this a student who missed the window had no route back.
        <InlineInviteButton userId={profile.id} inviteEmail={profile.email ?? ''} isResend />
      )}
      {!profile.isShadow && profile.email && (
        <Button asChild variant="secondary">
          <a href={`mailto:${profile.email}`}>
            <Mail aria-hidden="true" /> {t('detailMessageLabel')}
          </a>
        </Button>
      )}
      {isAnonymized ? null : profile.isShadow ? (
        <InviteShadowButton userId={profile.id} defaultEmail={profile.inviteEmail} />
      ) : !isModuleEnabled('lessons') ? null : (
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
