import {
  AssignmentStatusEnum,
  calculateAssignmentStatus,
  type AssignmentStatus,
} from '@/schemas/AssignmentSchema';

/**
 * Pure (Supabase-free) helpers for the assignments list: parsing the URL
 * searchParams into a typed filter/sort struct, and deriving counts + ordering
 * from already-fetched rows. `effectiveStatus` is the single source of truth for
 * "overdue" — computed at read time via `calculateAssignmentStatus`, never the
 * raw column (see docs/app-blueprint/06-assignments.md).
 */

export type AssignmentRow = {
  id: string;
  title: string;
  status: string; // raw persisted status
  effectiveStatus: AssignmentStatus; // derived (overdue computed at read time)
  dueDate: string | null;
  teacherId: string;
  studentId: string;
  studentName: string | null;
  studentEmail: string | null;
  /** `profiles.avatar_color` of the student, when picked. */
  studentColor: string | null;
  /** Title of the linked song, if the assignment has one. */
  songTitle: string | null;
  /** The brief — the row's second line. */
  description: string | null;
  createdAt: string;
  updatedAt: string;
  progress: { done: number; total: number };
};

export type AssignmentListCounts = {
  all: number;
  not_started: number;
  in_progress: number;
  completed: number;
  overdue: number;
  cancelled: number;
};

export const SORT_FIELDS = ['due_date', 'created_at', 'updated_at', 'title', 'status'] as const;
export type AssignmentSortField = (typeof SORT_FIELDS)[number];

/** Claude Design list tabs: Open (not started · in progress · overdue), Completed, Cancelled. */
export const ASSIGNMENT_TABS = ['open', 'completed', 'cancelled'] as const;
export type AssignmentTab = (typeof ASSIGNMENT_TABS)[number];

export type AssignmentListParams = {
  /** Tab over effective status groups; absent = no tab filter. */
  tab?: AssignmentTab;
  status?: AssignmentStatus; // tab filter over effective status; absent = All
  studentId?: string; // teacher/admin only
  search?: string; // title ilike
  sort?: AssignmentSortField; // absent = needs-attention default ordering
  dir: 'asc' | 'desc';
  /** 1-based page into the filtered+sorted set. */
  page: number;
  /** Assignment id shown in the slide-in detail panel, if any. */
  selected?: string;
};

/** Page size for the assignments list. */
export const ASSIGNMENTS_PAGE_SIZE = 50;

export type AssignmentListResult = {
  /** Just this page's rows. */
  rows: AssignmentRow[];
  counts: AssignmentListCounts;
  /** Rows matching the filter across every page — what the pager divides. */
  total: number;
  page: number;
  totalPages: number;
};

const first = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

/** Anything that is not a positive integer falls back to page 1. */
const parsePage = (raw: string | undefined): number => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 1;
};

/** Parse URL searchParams into a validated struct; invalid values fall back to defaults (never throws). */
export function parseAssignmentListParams(
  searchParams: Record<string, string | string[] | undefined>
): AssignmentListParams {
  const statusParsed = AssignmentStatusEnum.safeParse(first(searchParams.status));
  const sortRaw = first(searchParams.sort);
  const sort = (SORT_FIELDS as readonly string[]).includes(sortRaw ?? '')
    ? (sortRaw as AssignmentSortField)
    : undefined;
  const tabRaw = first(searchParams.tab);
  return {
    tab: (ASSIGNMENT_TABS as readonly string[]).includes(tabRaw ?? '')
      ? (tabRaw as AssignmentTab)
      : undefined,
    status: statusParsed.success ? statusParsed.data : undefined,
    studentId: first(searchParams.student)?.trim() || undefined,
    search: first(searchParams.q)?.trim() || undefined,
    sort,
    dir: first(searchParams.dir) === 'desc' ? 'desc' : 'asc',
    page: parsePage(first(searchParams.page)),
    selected: first(searchParams.selected)?.trim() || undefined,
  };
}

export const emptyAssignmentCounts = (): AssignmentListCounts => ({
  all: 0,
  not_started: 0,
  in_progress: 0,
  completed: 0,
  overdue: 0,
  cancelled: 0,
});

/** Re-derive effective status (overdue computed from due_date) for a raw persisted row. */
export const deriveEffectiveStatus = (dueDate: string | null, status: string): AssignmentStatus =>
  calculateAssignmentStatus(dueDate, status as AssignmentStatus);
