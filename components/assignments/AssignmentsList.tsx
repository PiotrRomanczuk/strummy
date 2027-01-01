import { AssignmentsBoard } from '@/components/assignments/AssignmentsList.Board';
import { AssignmentsListHeader } from '@/components/assignments/AssignmentsList.Header';
import { QuickAssign } from '@/components/assignments/list/QuickAssign';
import { QuickAssignCollapse } from '@/components/assignments/list/QuickAssign.Collapse';
import { StudentAssignmentsList } from '@/components/assignments/student/StudentAssignments.List';
import { StudentAssignmentPane } from '@/components/assignments/student/StudentAssignments.Pane';
import { studentHomeworkHref } from '@/components/assignments/assignment-href.helpers';
import { StudentAssignmentPickOne } from '@/components/assignments/student/StudentAssignments.PickOne';
import type {
  AssignmentListCounts,
  AssignmentRow,
  AssignmentTab,
} from '@/lib/services/assignment-list-params';
import type { SongOption, StudentOption } from '@/lib/services/lesson-form-data';

type Props = {
  rows: AssignmentRow[];
  counts: AssignmentListCounts;
  asStudent: boolean;
  canCreate?: boolean;
  students?: StudentOption[];
  /** Assignment id open in the student view's right pane, if any. */
  selected?: string;
  /** Teacher board tab. */
  tab?: AssignmentTab;
  /** Song library for the Quick assign card (teachers/admins). */
  songs?: SongOption[];
  /** Teacher board filters, echoed back into the links and the controls. */
  q?: string;
  studentId?: string;
  /** Pager: current page, matching rows across all pages, page count. */
  page?: number;
  total?: number;
  totalPages?: number;
};

/**
 * Design v2 assignments (1a-1d): teachers get the Open / Completed / Cancelled
 * board with search, student filter and pager beside Quick assign; students get
 * an inbox with the open assignment beside it (a phone shows the inbox only).
 */
export const AssignmentsList = async ({
  rows,
  counts,
  asStudent,
  canCreate,
  students,
  selected,
  tab,
  songs,
  q,
  studentId,
  page = 1,
  total = rows.length,
  totalPages = 1,
}: Props) => {
  if (asStudent) {
    const openId =
      selected ??
      rows.find((r) => r.effectiveStatus !== 'completed' && r.effectiveStatus !== 'cancelled')
        ?.id ??
      rows[0]?.id;
    return (
      <div className="flex min-h-full flex-col gap-6 bg-[var(--ivory)] px-0 pt-1 pb-16 text-[13px] leading-snug text-[var(--ink)] md:flex-row md:items-start md:px-8 md:pt-7">
        <StudentAssignmentsList
          rows={rows}
          counts={counts}
          selectedId={openId}
          page={page}
          total={total}
          totalPages={totalPages}
        />
        <div className="hidden min-w-0 flex-1 md:block">
          {openId ? (
            <StudentAssignmentPane
              assignmentId={openId}
              pinHref={selected ? undefined : studentHomeworkHref({ page, selected: openId })}
            />
          ) : (
            <StudentAssignmentPickOne />
          )}
        </div>
      </div>
    );
  }
  const current = { page, tab: tab ?? 'open', q, studentId } as const;
  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pt-5 pb-16 text-[13px] leading-snug text-[var(--ink)] md:px-8 md:pt-7">
      <AssignmentsListHeader counts={counts} canCreate={canCreate} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <AssignmentsBoard
          rows={rows}
          counts={counts}
          current={current}
          total={total}
          totalPages={totalPages}
          canCreate={canCreate}
          students={students}
        />
        {canCreate && students && songs && (
          <QuickAssignCollapse>
            <QuickAssign students={students} songs={songs} />
          </QuickAssignCollapse>
        )}
      </div>
    </div>
  );
};
