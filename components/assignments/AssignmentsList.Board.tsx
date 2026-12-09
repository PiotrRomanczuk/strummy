import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';
import { ListPagination } from '@/components/shared/ListPagination';
import {
  ASSIGNMENTS_PAGE_SIZE,
  type AssignmentListCounts,
  type AssignmentRow,
  type AssignmentTab,
} from '@/lib/services/assignment-list-params';
import type { StudentOption } from '@/lib/services/lesson-form-data';
import { cn } from '@/lib/utils';

import { AssignmentsEmptyFiltered } from './AssignmentsList.EmptyFiltered';
import { AssignmentsFilters } from './AssignmentsList.Filters';
import { AssignmentTeacherRow } from './AssignmentsList.TeacherRow';
import { assignmentsHref, type AssignmentsHrefState } from './assignment-href.helpers';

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

/** Design v2 1a left column: tabs, search + student filter, rows, pager. */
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
    <p className="m-0 px-5 py-10 text-center font-[family-name:var(--serif)] text-[var(--ink-4)] italic">
      {t('listEmptyTab')}
    </p>
  );

  return (
    <div className="min-w-0">
      <nav role="tablist" className="flex overflow-x-auto border-b border-[var(--rule)]">
        {(Object.keys(TAB_LABEL) as AssignmentTab[]).map((k) => {
          const isActive = k === current.tab;
          return (
            <Link
              key={k}
              role="tab"
              aria-selected={isActive}
              href={assignmentsHref({ tab: k }, current)}
              className={cn(
                '-mb-px flex min-h-11 items-center border-b-2 px-4 text-[13px] whitespace-nowrap no-underline md:px-5',
                isActive
                  ? 'border-[var(--gold-2)] font-medium text-[var(--ink)]'
                  : 'border-transparent text-[var(--ink-4)]'
              )}
            >
              {t(TAB_LABEL[k])} · {tabCount[k]}
            </Link>
          );
        })}
      </nav>
      <AssignmentsFilters current={current} students={students} />
      <div className="mt-3 overflow-hidden rounded-xl border border-[var(--rule)] bg-[var(--card)]">
        {rows.map((row) => (
          <AssignmentTeacherRow key={row.id} row={row} />
        ))}
        {rows.length === 0 && empty}
      </div>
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
