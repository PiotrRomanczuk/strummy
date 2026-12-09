import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { DataList, type DataListColumn } from '@/components/shared/DataList';
import EmptyState from '@/components/shared/EmptyState';
import { ListPagination } from '@/components/shared/ListPagination';
import {
  ASSIGNMENTS_PAGE_SIZE,
  type AssignmentListCounts,
  type AssignmentRow,
  type AssignmentTab,
} from '@/lib/services/assignment-list-params';
import type { StudentOption } from '@/lib/services/lesson-form-data';

import { AssignmentsEmptyFiltered } from './AssignmentsList.EmptyFiltered';
import { AssignmentsFilters } from './AssignmentsList.Filters';
import { AssignmentTeacherRow } from './AssignmentsList.TeacherRow';
import { assignmentsHref, type AssignmentsHrefState } from './assignment-href.helpers';
import { TEACHER_TEMPLATE } from './assignments-list.constants';

type Props = {
  rows: AssignmentRow[];
  counts: AssignmentListCounts;
  /** Filter state: tab, search, student, page. */
  current: AssignmentsHrefState;
  total: number;
  totalPages: number;
  canCreate?: boolean;
  students?: StudentOption[];
};

const TAB_LABEL: Record<AssignmentTab, string> = {
  open: 'listTabOpen',
  completed: 'listTabCompleted',
  cancelled: 'listTabCancelled',
};

/** Design v2 1a left column: tabs, search + student filter, DataList, pager. */
export const AssignmentsBoard = async ({
  rows,
  counts,
  current,
  total,
  totalPages,
  canCreate,
  students,
}: Props) => {
  const t = await getTranslations('Assignments');
  const tabCount: Record<AssignmentTab, number> = {
    open: counts.not_started + counts.in_progress + counts.overdue,
    completed: counts.completed,
    cancelled: counts.cancelled,
  };
  const hasFilters = Boolean(current.q || current.studentId);
  const from = (current.page - 1) * ASSIGNMENTS_PAGE_SIZE + 1;
  const to = Math.min(current.page * ASSIGNMENTS_PAGE_SIZE, total);
  const columns: DataListColumn[] = [
    { label: t('listColStudentTitle') },
    { label: t('listColProgress') },
    { label: t('listColDue') },
    { label: t('listColStatus') },
  ];

  const empty = hasFilters ? (
    <AssignmentsEmptyFiltered
      clearHref={assignmentsHref({ q: undefined, studentId: undefined }, current)}
    />
  ) : current.tab === 'open' && canCreate ? (
    <EmptyState
      title={t('listEmptyTeacher')}
      action={{ label: t('listNewAssignmentButton'), href: '/dashboard/assignments/new' }}
    />
  ) : (
    t('listEmptyTab')
  );

  return (
    <div className="min-w-0">
      <AssignmentsFilters current={current} students={students} />
      <nav role="tablist" className="ui-tabs mb-0! [scrollbar-width:none]">
        {(Object.keys(TAB_LABEL) as AssignmentTab[]).map((k) => (
          <Link
            key={k}
            role="tab"
            aria-selected={k === current.tab}
            href={assignmentsHref({ tab: k }, current)}
            className={`ui-tab${k === current.tab ? ' is-active' : ''}`}
          >
            {t(TAB_LABEL[k])}
            <span className="ui-tab-count">{tabCount[k]}</span>
          </Link>
        ))}
      </nav>
      <DataList columns={columns} template={TEACHER_TEMPLATE} attached empty={empty}>
        {rows.map((row) => (
          <AssignmentTeacherRow key={row.id} row={row} />
        ))}
      </DataList>
      <ListPagination
        page={current.page}
        totalPages={totalPages}
        hrefForPage={(page) => assignmentsHref({ page }, current)}
        labels={{
          prev: t('pagerPrev'),
          next: t('pagerNext'),
          status: t('pagerStatus', { from, to, total }),
        }}
      />
    </div>
  );
};
