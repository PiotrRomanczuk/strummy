import { getTranslations } from 'next-intl/server';

import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import { isModuleEnabled } from '@/lib/config/modules';
import type { StudentPreferences, StudentProfile } from '@/lib/services/student-detail-queries';
import type { StudentHealth } from '@/lib/services/student-health.helpers';

import { StudentAttentionBanner } from '../StudentDetail.About';
import { HeaderActions } from './StudentDetail.Header.Actions';
import { StudentHeaderBreadcrumb, StudentHeaderIdentity } from './StudentDetail.Header.Identity';
import { isAnonymizedProfile } from '@/lib/auth/account-deletion.constants';
import {
  StudentHeaderAnonymizedInfo,
  StudentHeaderShadowInfo,
} from './StudentDetail.Header.ShadowInfo';
import { StudentHeaderTiles, type StudentHeaderStats } from './StudentDetail.Header.Tiles';

export type { StudentHeaderStats };

type Props = {
  profile: StudentProfile;
  preferences: StudentPreferences | null;
  health: StudentHealth;
  stats: StudentHeaderStats;
  /** Staff viewer: only then the header renders any action. */
  canEdit?: boolean;
  canEditProfile?: boolean;
  canSeeAccount?: boolean;
};

/** Student header, design v2 1a / 1e: breadcrumb, identity, actions, banner, four tiles. */
export const StudentDetailHeader = async ({
  profile,
  preferences,
  health,
  stats,
  canEdit = false,
  canEditProfile = false,
  canSeeAccount = false,
}: Props) => {
  const t = await getTranslations('Users');
  const name = profile.fullName ?? profile.email ?? t('detailStudentFallback');
  const hasPractice = SHOW_PRACTICE_FEATURES && isModuleEnabled('practice');
  const isAtRisk = hasPractice && health.status === 'at_risk';
  const isAnonymized = isAnonymizedProfile(profile.id, profile.email);

  return (
    <div className="mb-6 flex flex-col gap-5 md:gap-6">
      <StudentHeaderBreadcrumb name={name} />
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <StudentHeaderIdentity
          profile={profile}
          preferences={preferences}
          health={hasPractice ? health : null}
          name={name}
          isAnonymized={isAnonymized}
        />
        <HeaderActions
          profile={profile}
          isAtRisk={isAtRisk}
          canEdit={canEdit}
          canEditProfile={canEditProfile}
          canSeeAccount={canSeeAccount}
          isAnonymized={isAnonymized}
        />
      </div>
      {canEdit && isAnonymized && <StudentHeaderAnonymizedInfo />}
      {canEdit && profile.isShadow && !isAnonymized && (
        <StudentHeaderShadowInfo profile={profile} />
      )}
      {isAtRisk && <StudentAttentionBanner profile={profile} health={health} />}
      <StudentHeaderTiles stats={stats} isAtRisk={isAtRisk} />
    </div>
  );
};
