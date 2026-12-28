import type {
  StudentPreferences,
  StudentProfile,
  StudentRecentLesson,
  StudentRepertoireRow,
} from '@/lib/services/student-detail-queries';
import type { PracticeDay } from '@/lib/services/student-health.helpers';
import { computeHealth, latestOf, latestPracticedAt } from '@/lib/services/student-health.helpers';
import type { NextLesson, PracticeSessionRow } from '@/lib/services/student-health-queries';
import type { Skill, StudentSkill } from '@/app/actions/student-skills';

import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import { isModuleEnabled } from '@/lib/config/modules';

import type { StudentFeature } from '@/lib/config/student-features';
import type { StudentBilling } from '@/lib/services/billing/student-billing-queries';
import type { StudentParent } from '@/lib/services/student-parent-queries';
import type { StudentCollaborations } from '@/lib/services/teacher-student-assign';
import { isAnonymizedProfile } from '@/lib/auth/account-deletion.constants';
import { cn } from '@/lib/utils';
import { StudentDetailBody } from './StudentDetail.Body';
import { StudentDetailHeader } from './header/StudentDetail.Header';
import { attendancePct, practiceStreak } from './practice/student-detail-stats.helpers';

export { Empty, formatMinutes } from './student-detail.shared';

type Props = {
  profile: StudentProfile;
  repertoire: StudentRepertoireRow[];
  lessons: StudentRecentLesson[];
  preferences: StudentPreferences | null; // IDA-4 — null when onboarding was never completed
  practiceHistory: PracticeDay[];
  practiceSessions: PracticeSessionRow[];
  nextLesson: NextLesson;
  /** True when the viewer is staff (admin/teacher) and may edit repertoire status. */
  canEdit?: boolean;
  /** Admin, or a teacher who teaches this student: Archive on the card (#1178). */
  canEditProfile?: boolean;
  /** Admin: the sign-in account page. */
  canSeeAccount?: boolean;
  /** All-time completed lessons — the fourth stat tile. */
  lessonsCompleted?: number;
  studentSkills?: StudentSkill[];
  availableSkills?: Skill[];
  enabledFeatures?: StudentFeature[];
  /** Staff only — the "Rozliczenia" tab. */
  billing?: StudentBilling | null;
  /** The viewer teaches this student (active link) and may end the collaboration. */
  canEndCollaboration?: boolean;
  /** Admin only: every collaboration of the student, and the teachers to assign. */
  collaborations?: StudentCollaborations | null;
  /** Staff only — the "Parent or guardian" card. */
  parent?: StudentParent | null;
  /** Teacher's "Goals / notes" (staff only); null when none or not staff. */
  privateNote?: string | null;
};

export const StudentDetail = ({
  profile,
  repertoire,
  lessons,
  preferences,
  practiceHistory,
  practiceSessions,
  nextLesson,
  canEdit = false,
  canEditProfile = false,
  canSeeAccount = false,
  lessonsCompleted = 0,
  studentSkills = [],
  availableSkills = [],
  enabledFeatures = [],
  billing = null,
  parent = null,
  canEndCollaboration = false,
  collaborations = null,
  privateNote = null,
}: Props) => {
  const now = new Date();
  const lastPracticed = latestOf(
    latestPracticedAt(repertoire),
    ...practiceSessions.map((s) => s.createdAt)
  );
  const health = computeHealth(lastPracticed, now, profile.createdAt);
  const past = lessons.filter((l) => Date.parse(l.scheduledAt) < now.getTime());

  return (
    <div
      className={cn(
        'min-h-full max-w-full bg-[var(--ivory)] px-4 pb-16 pt-6 text-[13px] leading-[1.4] text-[var(--ink)] md:px-8 md:pt-7',
        // Staff on a phone get the pinned action bar (70px, 120px when it wraps): keep the last card clear of it.
        canEdit && 'max-md:pb-36'
      )}
    >
      <StudentDetailHeader
        profile={profile}
        preferences={preferences}
        health={health}
        canEdit={canEdit}
        canEditProfile={canEditProfile}
        canSeeAccount={canSeeAccount}
        stats={{
          streak: practiceStreak(practiceHistory, now),
          daysSincePractice: health.daysSincePractice,
          attendance: attendancePct(lessons, now),
          attended: past.length,
          repertoire: repertoire.length,
          lessonsCompleted: lessonsCompleted,
        }}
      />
      <StudentDetailBody
        repertoire={repertoire}
        lessons={lessons}
        // The chart shows two weeks; only the streak above needs the whole history.
        practiceHistory={practiceHistory.slice(-14)}
        practiceSessions={practiceSessions}
        now={now.getTime()}
        nextLesson={nextLesson}
        canEdit={canEdit}
        studentId={profile.id}
        studentSkills={studentSkills}
        availableSkills={availableSkills}
        enabledFeatures={enabledFeatures}
        billing={billing}
        parent={parent}
        canEndCollaboration={canEndCollaboration}
        collaborations={collaborations}
        privateNote={privateNote}
        isAnonymized={isAnonymizedProfile(profile.id, profile.email)}
        isAtRisk={
          SHOW_PRACTICE_FEATURES && isModuleEnabled('practice') && health.status === 'at_risk'
        }
      />
    </div>
  );
};
