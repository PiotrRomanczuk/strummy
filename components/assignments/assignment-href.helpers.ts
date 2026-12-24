import { buildListHref } from '@/components/shared/list-href.helpers';
import type { AssignmentTab } from '@/lib/services/assignment-list-params';

export const ASSIGNMENTS_PATH = '/dashboard/assignments';

/** The list state the teacher board keeps in the query string. */
export type AssignmentsHrefState = {
  page: number;
  selected?: string;
  tab: AssignmentTab;
  q?: string;
  studentId?: string;
};

/** The student's list: a page of it, with one homework open beside it. */
export const studentHomeworkHref = (state: { page: number; selected?: string }): string =>
  buildListHref(ASSIGNMENTS_PATH, state, state, ({ selected }) => ({ selected }));

/** Current filters plus one override; changing a filter returns to page 1. */
export const assignmentsHref = (
  next: Partial<AssignmentsHrefState>,
  current: AssignmentsHrefState
): string =>
  buildListHref(ASSIGNMENTS_PATH, next, current, (m) => ({
    tab: m.tab !== 'open' ? m.tab : undefined,
    q: m.q,
    student: m.studentId,
  }));
