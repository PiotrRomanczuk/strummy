import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { ChecklistSchema, checklistProgress } from '@/schemas/AssignmentSchema';
import type { AssignmentStatus } from '@/schemas/AssignmentSchema';
import {
  emptyAssignmentCounts,
  type AssignmentListParams,
  type AssignmentListResult,
  type AssignmentRow,
} from '@/lib/services/assignment-list-params';
import {
  countByStatus,
  ordersFor,
  eqFiltersFor,
  pageWindow,
  searchPatternFor,
  statusesFor,
  totalFor,
  type AssignmentListScope,
} from '@/lib/services/assignment-list-query';

export type {
  AssignmentRow,
  AssignmentListCounts,
  AssignmentListParams,
  AssignmentListResult,
  AssignmentSortField,
} from '@/lib/services/assignment-list-params';
export { parseAssignmentListParams } from '@/lib/services/assignment-list-params';
export type { AssignmentListScope } from '@/lib/services/assignment-list-query';

/** Security-invoker view over `assignments` with effective status + ranks. */
const LIST_VIEW = 'assignment_list_items';

// Translation-key lookup (not the label itself) — callers supply `t` from
// their own `useTranslations('Assignments')`/`getTranslations('Assignments')`
// so the label renders in the active locale. Mirrors lessonStatusLabel in
// components/lessons/detail/primitives.tsx.
const STATUS_KEYS: Record<string, string> = {
  not_started: 'statusNotStarted',
  in_progress: 'statusInProgress',
  completed: 'statusCompleted',
  overdue: 'statusOverdue',
  cancelled: 'statusCancelled',
};

const STATUS_COLOURS: Record<string, string> = {
  not_started: 'var(--ink-4)',
  in_progress: 'var(--gold-2)',
  completed: 'var(--success)',
  overdue: 'var(--danger)',
  cancelled: 'var(--ink-4)',
};

export const assignmentStatusLabel = (s: string, t: (key: string) => string): string => {
  const key = STATUS_KEYS[s];
  return key ? t(key) : s;
};
export const assignmentStatusColour = (s: string): string => STATUS_COLOURS[s] ?? 'var(--ink-4)';

type RawAssignment = {
  id: string;
  title: string;
  status: string;
  effective_status: string;
  due_date: string | null;
  teacher_id: string;
  student_id: string;
  created_at: string;
  updated_at: string | null;
  checklist: unknown;
  description: string | null;
  student: RawStudent | RawStudent[] | null;
  song: { title: string | null } | { title: string | null }[] | null;
};

type RawStudent = { full_name: string | null; email: string | null; avatar_color?: string | null };

const LIST_SELECT =
  'id, title, status, effective_status, due_date, teacher_id, student_id, created_at, updated_at, checklist, description, student:profiles!student_id(full_name, email, avatar_color), song:songs!song_id(title)';

const mapRow = (row: RawAssignment): AssignmentRow => {
  const student = Array.isArray(row.student) ? row.student[0] : row.student;
  const song = Array.isArray(row.song) ? row.song[0] : row.song;
  const checklist = ChecklistSchema.safeParse(row.checklist).data ?? [];
  const { done, total } = checklistProgress(checklist);
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    effectiveStatus: row.effective_status as AssignmentStatus,
    dueDate: row.due_date ?? null,
    teacherId: row.teacher_id,
    studentId: row.student_id,
    studentName: student?.full_name ?? null,
    studentEmail: student?.email ?? null,
    studentColor: student?.avatar_color ?? null,
    songTitle: song?.title ?? null,
    description: row.description ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
    progress: { done, total },
  };
};

const EMPTY_RESULT: AssignmentListResult = {
  rows: [],
  counts: emptyAssignmentCounts(),
  total: 0,
  page: 1,
  totalPages: 1,
};

/**
 * Role-scoped assignments list: whose rows (a student's own, a teacher's, or
 * every row RLS lets an admin read — ASG-6), the tab / status / student /
 * search filters, ordering and one page, all in the database. Counts span the
 * whole filter before the tab, so the tab badges stay stable.
 */
export async function getAssignmentsList(
  profileId: string,
  scope: AssignmentListScope,
  params: AssignmentListParams
): Promise<AssignmentListResult> {
  const supabase = await createClient();
  const counts = await countByStatus(supabase, LIST_VIEW, profileId, scope, params);
  if (!counts) return EMPTY_RESULT;

  const statuses = statusesFor(params);
  const total = totalFor(counts, statuses);
  const { page, totalPages, from, to } = pageWindow(params.page, total);
  if (total === 0) return { ...EMPTY_RESULT, counts };

  let query = supabase
    .from(LIST_VIEW)
    .select(LIST_SELECT)
    .is('deleted_at', null)
    .in('effective_status', statuses);
  for (const [column, value] of eqFiltersFor(profileId, scope, params)) {
    query = query.eq(column, value);
  }
  const pattern = searchPatternFor(params);
  if (pattern) query = query.ilike('title', pattern);
  for (const o of ordersFor(params)) {
    query = query.order(o.column, { ascending: o.ascending, nullsFirst: o.nullsFirst });
  }
  const { data, error } = await query.range(from, to);
  if (error) {
    logger.warn('[assignments-queries] list error', { code: error.code });
    return { ...EMPTY_RESULT, counts };
  }

  const rows = (data ?? []).map((row) => mapRow(row as unknown as RawAssignment));
  return { rows, counts, total, page, totalPages };
}
