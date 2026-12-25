import { isAnonymizedProfile } from '@/lib/auth/account-deletion.constants';
import type { StudentProfile } from '@/lib/services/student-detail-queries';

import { HeaderActionBar } from './StudentDetail.Header.ActionBar';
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
export const HeaderActions = ({
  profile,
  isAtRisk,
  canEdit = false,
  canEditProfile = false,
  canSeeAccount = false,
  isAnonymized = false,
}: Props) => {
  if (!canEdit) return null;
  return (
    // Desktop: one row (More, re-send, Message, primary). Phone (design v2 1f): this
    // box dissolves; "More" moves beside the name, the rest into the pinned bar.
    <div className="flex flex-wrap items-center gap-2 max-md:contents">
      <div className="md:contents max-md:absolute max-md:top-0 max-md:right-0">
        <HeaderMore
          studentId={profile.id}
          isShadow={profile.isShadow}
          isAnonymized={isAnonymizedProfile(profile.id, profile.email)}
          canEditProfile={canEditProfile}
          canSeeAccount={canSeeAccount}
          isArchived={profile.studentStatus === 'archived'}
        />
      </div>
      <HeaderActionBar profile={profile} isAtRisk={isAtRisk} isAnonymized={isAnonymized} />
    </div>
  );
};
