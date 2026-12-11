'use client';

import { useTranslations } from 'next-intl';

import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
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

import { LessonsCard } from './StudentDetail.Lessons';
import { NextLessonCard } from './StudentDetail.NextLesson';
import { TeacherNoteCard } from './StudentDetail.Note';
import { StudentFeaturesCard } from './StudentDetail.Features';
import { StudentParentCard } from './StudentDetail.Parent';
import { StudentCollaborationCard } from './StudentDetail.Collaboration';
import { StudentActivity } from './StudentDetail.Activity';
import { StudentPracticeMinutes } from './practice/StudentDetail.PracticeMinutes';
import { PracticeLogCard } from './practice/StudentDetail.PracticeLog';
import { StudentDetailRepertoire } from './StudentDetail.Repertoire';
import { StudentDetailBilling } from './billing/StudentDetail.Billing';
import { SkillsChecklist } from '@/components/curriculum';
import { Card, CardHeader } from './student-detail.shared';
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
 * would silently ignore a flag flip under any kind of module reuse.
 */
const visibleTabs = (hasBilling: boolean): readonly { key: StudentTabKey; labelKey: string }[] =>
  ALL_TAB_DEFS.filter(
    (td) =>
      (SHOW_PRACTICE_FEATURES || td.key !== 'practice') && (hasBilling || td.key !== 'billing')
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
  /** Staff only: the linked parent, or what the intake form knows about one. */
  parent?: StudentParent | null;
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
}: Props) => {
  const t = useTranslations('Users');
  const tSongs = useTranslations('Songs');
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
        <div className="ui-detail-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
            {SHOW_PRACTICE_FEATURES && (
              <StudentPracticeMinutes days={practiceHistory} isAtRisk={isAtRisk} />
            )}
            <StudentActivity sessions={practiceSessions} lessons={lessons} now={now} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
            <NextLessonCard lesson={nextLesson} studentId={studentId} isAtRisk={isAtRisk} />
            <TeacherNoteCard lessons={lessons} />
            {canEdit && (
              <StudentFeaturesCard studentId={studentId} enabledFeatures={enabledFeatures} />
            )}
            {canEdit && parent && <StudentParentCard studentId={studentId} parent={parent} />}
            {canEndCollaboration && <StudentCollaborationCard studentId={studentId} />}
          </div>
        </div>
      )}

      {tab === 'lessons' && <LessonsCard lessons={lessons} />}

      {tab === 'repertoire' && (
        <Card>
          <CardHeader
            eyebrow={t('detailRepertoireEyebrow')}
            title={t('detailRepertoireTitle')}
            meta={
              repertoire.length > 0
                ? `${repertoire.length} ${
                    repertoire.length === 1
                      ? tSongs('songCountSingular')
                      : tSongs('songCountPlural')
                  }`
                : undefined
            }
          />
          <StudentDetailRepertoire repertoire={repertoire} canEdit={canEdit} />
        </Card>
      )}

      {tab === 'skills' && (
        <SkillsChecklist
          studentId={studentId}
          studentSkills={studentSkills}
          availableSkills={availableSkills}
          canEdit={canEdit}
        />
      )}

      {SHOW_PRACTICE_FEATURES && tab === 'practice' && (
        <PracticeLogCard sessions={practiceSessions} />
      )}

      {billing && tab === 'billing' && (
        <StudentDetailBilling studentId={studentId} billing={billing} />
      )}
    </div>
  );
};
