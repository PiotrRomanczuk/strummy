'use client';

import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import type { PracticeDay } from '@/lib/services/student-health.helpers';
import type { StudentRecentLesson } from '@/lib/services/student-detail-queries';
import type { NextLesson, PracticeSessionRow } from '@/lib/services/student-health-queries';
import type { StudentFeature } from '@/lib/config/student-features';
import type { StudentParent } from '@/lib/services/student-parent-queries';

import { StudentActivity } from '../StudentDetail.Activity';
import { StudentCollaborationCard } from '../StudentDetail.Collaboration';
import { StudentFeaturesCard } from '../StudentDetail.Features';
import { NextLessonCard } from '../StudentDetail.NextLesson';
import { TeacherNoteCard } from '../StudentDetail.Note';
import { OvCard } from './StudentDetail.OverviewCard';
import { StudentParentCard } from '../parent/StudentDetail.Parent';
import { StudentPracticeMinutes } from '../practice/StudentDetail.PracticeMinutes';

type Props = {
  studentId: string;
  lessons: StudentRecentLesson[];
  practiceHistory: PracticeDay[];
  practiceSessions: PracticeSessionRow[];
  /** Server render time (ms) — keeps "past lesson" filtering pure. */
  now: number;
  nextLesson: NextLesson;
  canEdit: boolean;
  enabledFeatures: StudentFeature[];
  isAtRisk: boolean;
  canEndCollaboration: boolean;
  parent: StudentParent | null;
  /** Teacher's "Goals / notes" from the student form (#3744). */
  privateNote?: string | null;
};

/** "Overview" tab of design v2 1a: what is happening (left) and what to do / settings (right). */
export const StudentDetailOverview = ({
  studentId,
  lessons,
  practiceHistory,
  practiceSessions,
  now,
  nextLesson,
  canEdit,
  enabledFeatures,
  isAtRisk,
  canEndCollaboration,
  parent,
  privateNote = null,
}: Props) => {
  return (
    <div className="grid grid-cols-1 items-start gap-[18px] min-[900px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        {SHOW_PRACTICE_FEATURES && (
          <StudentPracticeMinutes days={practiceHistory} isAtRisk={isAtRisk} />
        )}
        <StudentActivity sessions={practiceSessions} lessons={lessons} now={now} />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <NextLessonCard lesson={nextLesson} studentId={studentId} isAtRisk={isAtRisk} />
        <TeacherNoteCard lessons={lessons} goals={privateNote} />
        {canEdit && <StudentFeaturesCard studentId={studentId} enabledFeatures={enabledFeatures} />}
        {((canEdit && parent) || canEndCollaboration) && (
          <OvCard className="divide-y divide-[var(--rule-2)]">
            {canEdit && parent && <StudentParentCard studentId={studentId} parent={parent} />}
            {canEndCollaboration && <StudentCollaborationCard studentId={studentId} />}
          </OvCard>
        )}
      </div>
    </div>
  );
};
