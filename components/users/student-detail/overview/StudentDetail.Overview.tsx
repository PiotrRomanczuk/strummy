'use client';

import { SHOW_PRACTICE_FEATURES } from '@/lib/config/features';
import { isModuleEnabled } from '@/lib/config/modules';
import type { PracticeDay } from '@/lib/services/student-health.helpers';
import type { StudentRecentLesson } from '@/lib/services/student-detail-queries';
import type { NextLesson, PracticeSessionRow } from '@/lib/services/student-health-queries';
import { availableStudentFeatures, type StudentFeature } from '@/lib/config/student-features';
import { cn } from '@/lib/utils';
import type { StudentParent } from '@/lib/services/student-parent-queries';
import type { StudentCollaborations } from '@/lib/services/teacher-student-assign';

import { StudentActivity } from '../StudentDetail.Activity';
import { StudentCollaborationCard } from '../StudentDetail.Collaboration';
import { StudentCollaborationAdmin } from '../collaboration/StudentDetail.CollaborationAdmin';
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
  /** Admin only: assign the student to a teacher, end any collaboration. */
  collaborations?: StudentCollaborations | null;
  parent: StudentParent | null;
  /** Teacher's "Goals / notes" from the student form (#3744). */
  privateNote?: string | null;
  /** Anonymised profile: no "schedule", no parent card, no teacher assignment. */
  isAnonymized?: boolean;
};

/**
 * Phone (design v2 1f): the columns dissolve into one list ordered next lesson,
 * note, then activity, then settings. Desktop keeps the two columns.
 */
const COLUMN = 'flex min-w-0 flex-col gap-4 max-md:contents';

/**
 * "Overview" tab of design v2 1a: what is happening (left) and what to do /
 * settings (right). A card fed by a switched-off module is left out (#4049).
 */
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
  collaborations = null,
  parent,
  privateNote = null,
  isAnonymized = false,
}: Props) => {
  const hasLessons = isModuleEnabled('lessons');
  const hasPracticeData = isModuleEnabled('practice');
  const hasPractice = SHOW_PRACTICE_FEATURES && hasPracticeData;
  const hasFeatures = availableStudentFeatures().length > 0;
  const hasActivity = hasLessons || hasPracticeData;
  return (
    <div
      className={cn(
        'grid grid-cols-1 items-start gap-[18px] max-md:gap-4',
        // Nothing to report on the left (other modules are off): one column, not an empty half.
        hasActivity ? 'min-[900px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]' : 'max-w-[640px]'
      )}
    >
      {hasActivity && (
        <div className={COLUMN}>
          {hasPractice && (
            <div className="min-w-0 max-md:order-3">
              <StudentPracticeMinutes days={practiceHistory} isAtRisk={isAtRisk} />
            </div>
          )}
          <div className="min-w-0 max-md:order-3">
            <StudentActivity
              sessions={hasPracticeData ? practiceSessions : []}
              lessons={hasLessons ? lessons : []}
              now={now}
            />
          </div>
        </div>
      )}
      <div className={COLUMN}>
        {hasLessons && !isAnonymized && (
          <div className="min-w-0 max-md:order-1">
            <NextLessonCard lesson={nextLesson} studentId={studentId} isAtRisk={isAtRisk} />
          </div>
        )}
        <div className="min-w-0 max-md:order-2">
          <TeacherNoteCard lessons={hasLessons ? lessons : []} goals={privateNote} />
        </div>
        {canEdit && hasFeatures && (
          <div className="min-w-0 max-md:order-4">
            <StudentFeaturesCard studentId={studentId} enabledFeatures={enabledFeatures} />
          </div>
        )}
        {((canEdit && parent && !isAnonymized) || canEndCollaboration) && (
          <OvCard className="divide-y divide-[var(--rule-2)] max-md:order-4">
            {canEdit && parent && !isAnonymized && (
              <StudentParentCard studentId={studentId} parent={parent} />
            )}
            {canEndCollaboration && <StudentCollaborationCard studentId={studentId} />}
          </OvCard>
        )}
        {collaborations && (
          <div className="min-w-0 max-md:order-4">
            <StudentCollaborationAdmin
              studentId={studentId}
              collaborations={collaborations}
              canAssign={!isAnonymized}
            />
          </div>
        )}
      </div>
    </div>
  );
};
