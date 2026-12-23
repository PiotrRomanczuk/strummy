'use client';

import { useTranslations } from 'next-intl';

import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import { isModuleEnabled } from '@/lib/config/modules';
import type { PracticeDay } from '@/lib/services/student-health.helpers';
import type {
  StudentRecentLesson,
  StudentRepertoireRow,
} from '@/lib/services/student-detail-queries';
import type { NextLesson, PracticeSessionRow } from '@/lib/services/student-health-queries';
import type { Skill, StudentSkill } from '@/app/actions/student-skills';
import type { StudentFeature } from '@/lib/config/student-features';
import type { StudentBilling } from '@/lib/services/billing/student-billing-queries';
import type { StudentParent } from '@/lib/services/student-parent-queries';
import type { StudentCollaborations } from '@/lib/services/teacher-student-assign';

import { LessonsCard } from './StudentDetail.Lessons';
import { StudentDetailOverview } from './overview/StudentDetail.Overview';
import { PracticeLogCard } from './practice/StudentDetail.PracticeLog';
import { StudentDetailRepertoire } from './StudentDetail.Repertoire';
import { StudentDetailBilling } from './billing/StudentDetail.Billing';
import { SkillsChecklist } from '@/components/curriculum';
import { StudentDetailTabs } from './tabs/StudentDetail.Tabs';
import { useStudentTab } from './tabs/useStudentTab';
import type { StudentTabKey } from './tabs/student-detail-tab.helpers';

const ALL_TAB_DEFS = [
  { key: 'overview', labelKey: 'detailTabOverview' },
  { key: 'lessons', labelKey: 'detailTabLessons' },
  { key: 'repertoire', labelKey: 'detailTabRepertoire' },
  { key: 'skills', labelKey: 'detailTabSkills' },
  { key: 'practice', labelKey: 'detailTabPractice' },
  { key: 'billing', labelKey: 'detailTabBilling' },
] as const satisfies readonly { key: StudentTabKey; labelKey: string }[];

/**
 * Read at render, not at module load: a module-level constant would freeze the
 * flag at import time, which makes the tab list untestable in both states and
 * would silently ignore a flag flip under any kind of module reuse. A tab of a
 * switched-off module is left out, and `?tab=` then falls back to the overview.
 */
const visibleTabs = (hasBilling: boolean): readonly { key: StudentTabKey; labelKey: string }[] =>
  ALL_TAB_DEFS.filter(
    (td) =>
      // The overview is the card itself; every other tab is another module's data.
      (td.key === 'overview' || isModuleEnabled(td.key)) &&
      (SHOW_PRACTICE_FEATURES || td.key !== 'practice') &&
      (hasBilling || td.key !== 'billing')
  );

type Props = {
  repertoire: StudentRepertoireRow[];
  lessons: StudentRecentLesson[];
  practiceHistory: PracticeDay[];
  practiceSessions: PracticeSessionRow[];
  /** Server render time (ms) — keeps "past lesson" filtering pure. */
  now: number;
  nextLesson: NextLesson;
  canEdit: boolean;
  studentId: string;
  studentSkills: StudentSkill[];
  availableSkills: Skill[];
  enabledFeatures: StudentFeature[];
  /** Practice health says at risk — tints the cards red, as in the mockup. */
  isAtRisk: boolean;
  /** Staff only: the "Rozliczenia" tab. Absent, the tab is not shown. */
  billing?: StudentBilling | null;
  /** The viewer has an active link with this student: show "End collaboration". */
  canEndCollaboration?: boolean;
  /** Admin only: the student's collaborations, to assign or end. */
  collaborations?: StudentCollaborations | null;
  privateNote?: string | null;
  /** Staff only: the linked parent, or what the intake form knows about one. */
  parent?: StudentParent | null;
  /** Anonymised profile: no scheduling, parent or teacher assignment. */
  isAnonymized?: boolean;
};

/**
 * Tabbed body of the student-detail view. The only client-stateful piece —
 * everything it renders is presentational and receives server-computed props,
 * so no server-only module reaches the client bundle.
 */
export const StudentDetailBody = ({
  repertoire,
  lessons,
  practiceHistory,
  practiceSessions,
  now,
  nextLesson,
  canEdit,
  studentId,
  studentSkills,
  availableSkills,
  enabledFeatures,
  isAtRisk,
  billing,
  parent = null,
  canEndCollaboration = false,
  collaborations = null,
  privateNote = null,
  isAnonymized = false,
}: Props) => {
  const t = useTranslations('Users');
  const tabDefs = visibleTabs(Boolean(billing));
  const [tab, selectTab] = useStudentTab(tabDefs.map((td) => td.key));

  return (
    <div>
      <StudentDetailTabs
        tabs={tabDefs.map((td) => ({
          key: td.key,
          label: t(td.labelKey),
          count: td.key === 'repertoire' ? repertoire.length : undefined,
        }))}
        active={tab}
        onSelect={selectTab}
        ariaLabel={t('detailTabsAriaLabel')}
      />

      {tab === 'overview' && (
        <StudentDetailOverview
          studentId={studentId}
          lessons={lessons}
          practiceHistory={practiceHistory}
          practiceSessions={practiceSessions}
          now={now}
          nextLesson={nextLesson}
          canEdit={canEdit}
          enabledFeatures={enabledFeatures}
          isAtRisk={isAtRisk}
          canEndCollaboration={canEndCollaboration}
          collaborations={collaborations}
          privateNote={privateNote}
          parent={parent}
          isAnonymized={isAnonymized}
        />
      )}

      {tab === 'lessons' && isModuleEnabled('lessons') && (
        <LessonsCard lessons={lessons} studentId={studentId} canEdit={canEdit} />
      )}

      {tab === 'repertoire' && isModuleEnabled('repertoire') && (
        <StudentDetailRepertoire repertoire={repertoire} studentId={studentId} canEdit={canEdit} />
      )}

      {tab === 'skills' && isModuleEnabled('skills') && (
        <SkillsChecklist
          studentId={studentId}
          studentSkills={studentSkills}
          availableSkills={availableSkills}
          canEdit={canEdit}
        />
      )}

      {SHOW_PRACTICE_FEATURES && tab === 'practice' && isModuleEnabled('practice') && (
        <PracticeLogCard sessions={practiceSessions} />
      )}

      {billing && tab === 'billing' && (
        <StudentDetailBilling studentId={studentId} billing={billing} />
      )}
    </div>
  );
};
