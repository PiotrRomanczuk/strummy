import { getTranslations } from 'next-intl/server';

import type { AssignmentDetail } from '@/lib/services/assignment-detail-queries';
import { getChecklistExercises } from '@/lib/services/checklist-exercises';
import { assignmentStatusLabel } from '@/lib/services/assignments-queries';
import type { AssignmentStatus } from '@/schemas/AssignmentSchema';
import { AssignmentStatusActions } from '../status/AssignmentStatusActions';
import { ChecklistView } from '../checklist/ChecklistView';
import { ChordDrillView } from '../chord-drill/ChordDrillView';
import { EYEBROW_CLASS } from './assignment-detail.helpers';

type Props = {
  assignment: AssignmentDetail;
  canManage: boolean; // teacher/admin
  canAct: boolean; // owning student or manager — may change status
  effectiveStatus: AssignmentStatus;
  /** See AssignmentHandIn. */
  pinHref?: string;
};

/**
 * The "do the work → hand it in" body of the detail Progress card: chord-drill
 * and checklist tick-offs feed a clearly-framed status action. For an owning
 * student this reads as the submit path; a teacher/admin sees a neutral
 * "update status" framing. Media upload + practice-log chart are a later wave.
 */
export const AssignmentSubmitPanel = async ({
  assignment,
  canManage,
  canAct,
  effectiveStatus,
  pinHref,
}: Props) => {
  const [t, exercises] = await Promise.all([
    getTranslations('Assignments'),
    getChecklistExercises(assignment.checklist),
  ]);
  const isStudentSubmitter = canAct && !canManage;
  const isClosed = effectiveStatus === 'completed' || effectiveStatus === 'cancelled';
  const hasWorkItems = Boolean(assignment.chordDrill) || assignment.checklist.length > 0;

  return (
    <div className="flex flex-col gap-4">
      {assignment.chordDrill && (
        // Only the owning student, never a manager: the drill result is saved
        // through `student_complete_chord_drill`, which rejects anyone but
        // `assignment.student_id`.
        <ChordDrillView
          assignmentId={assignment.id}
          drill={assignment.chordDrill}
          result={assignment.chordDrillResult}
          canAct={isStudentSubmitter}
          status={effectiveStatus}
        />
      )}
      {/* Keyed by homework: beside the student's list the panel stays mounted when
          another one is opened, and both keep state of their own. */}
      {assignment.checklist.length > 0 && (
        <ChecklistView
          key={assignment.id}
          assignmentId={assignment.id}
          items={assignment.checklist}
          canToggle={canAct}
          exercises={exercises}
        />
      )}

      {canAct ? (
        <div className={hasWorkItems ? 'border-t border-border pt-4' : undefined}>
          <h3 className={EYEBROW_CLASS}>
            {isStudentSubmitter ? t('detailHandItInLabel') : t('detailUpdateStatusLabel')}
          </h3>
          {/* Drop the hand-in instruction once the work is handed in. */}
          {isStudentSubmitter && !isClosed && (
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
              {t('detailHandItInHint')}
            </p>
          )}
          <div className="mt-3">
            <AssignmentStatusActions
              key={assignment.id}
              assignmentId={assignment.id}
              currentStatus={assignment.status as AssignmentStatus}
              canManage={canManage}
              pinHref={pinHref}
            />
          </div>
        </div>
      ) : (
        <div className="font-mono text-[11px] text-muted-foreground">
          {t('detailStatusPrefix')} {assignmentStatusLabel(effectiveStatus, t)}
        </div>
      )}
    </div>
  );
};
