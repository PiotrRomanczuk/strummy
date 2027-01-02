import { getTranslations } from 'next-intl/server';

import type {
  // Aliased: the query-layer row type and this component now share the plain
  // name, and the component owns the file.
  AssignmentDetail as AssignmentDetailRow,
  AssignmentHistoryEntry,
} from '@/lib/services/assignment-detail-queries';
import { deriveEffectiveStatus } from '@/lib/services/assignment-list-params';
import { SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
import { Card } from '@/components/ui/card';
import { VALID_STATUS_TRANSITIONS, type AssignmentStatus } from '@/schemas/AssignmentSchema';
import { EYEBROW_CLASS } from './assignment-detail.helpers';
import { AssignmentDetailDescription } from './AssignmentDetail.Description';
import { AssignmentDetailHeader } from './AssignmentDetail.Header';
import { AssignmentSubmitPanel } from './AssignmentDetail.SubmitPanel';
import { AssignmentDetailToolbar } from './AssignmentDetail.Toolbar';

type Props = {
  assignment: AssignmentDetailRow;
  canManage: boolean; // teacher/admin
  canAct: boolean; // owning student or manager — may change status
  history: AssignmentHistoryEntry[]; // ASG-2 — teacher/admin view only for now
};

export const AssignmentDetail = async ({ assignment, canManage, canAct, history }: Props) => {
  const t = await getTranslations('Assignments');
  // Same read-time derivation as the list: a past-due open assignment shows
  // OVERDUE here too, not its raw persisted status.
  const effectiveStatus = deriveEffectiveStatus(assignment.dueDate, assignment.status);
  const isStudentView = canAct && !canManage;
  const studentDisplay =
    assignment.studentName ?? assignment.studentEmail ?? t('detailStudentFallback');
  const transitions = (VALID_STATUS_TRANSITIONS[assignment.status as AssignmentStatus] ??
    []) as AssignmentStatus[];

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-5 px-4 py-6 pb-28 text-foreground md:px-8 md:pb-16">
      <AssignmentDetailToolbar
        assignmentId={assignment.id}
        canManage={canManage}
        canCancel={transitions.includes('cancelled')}
        history={history}
      />
      <AssignmentDetailHeader
        title={assignment.title}
        status={effectiveStatus}
        dueDate={assignment.dueDate}
        studentId={assignment.studentId}
        studentDisplay={studentDisplay}
        isStudentView={isStudentView}
        dailyTargetMinutes={SHOW_ASSIGNMENT_EXTRAS ? assignment.dailyTargetMinutes : null}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <AssignmentDetailDescription assignment={assignment} />
        <Card className="gap-0 p-5">
          <h2 className={EYEBROW_CLASS}>
            {isStudentView ? t('detailYourPracticeCardTitle') : t('detailProgressCardTitle')}
          </h2>
          <div className="mt-3">
            <AssignmentSubmitPanel
              assignment={assignment}
              canManage={canManage}
              canAct={canAct}
              effectiveStatus={effectiveStatus}
            />
          </div>
        </Card>
      </div>
    </div>
  );
};
