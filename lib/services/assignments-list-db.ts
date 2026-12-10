import type { SupabaseClient } from '@supabase/supabase-js';

import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { ChecklistSchema, checklistProgress } from '@/schemas/AssignmentSchema';
import type { AssignmentStatus } from '@/schemas/AssignmentSchema';
import {
  emptyAssignmentCounts,
  type AssignmentListCounts,
  type AssignmentListParams,
  type AssignmentListResult,
  type AssignmentRow,
} from '@/lib/services/assignment-list-params';
import {
  COUNTED_STATUSES,
  eqFiltersFor,
  ordersFor,
  pageWindow,
  searchPatternFor,
  statusesFor,
  totalFor,
  type AssignmentListScope,
} from '@/lib/services/assignment-list-query';

/**
 * The assignments list read from `assignment_list_items`, a security-invoker
 * view over `assignments` with the effective status and ordering ranks.
 * Pure decisions (which filters, orderings, page) live in assignment-list-query.ts.
 */
const LIST_VIEW = 'assignment_list_items';

/** Per-effective-status counts over the scope + student + search filter (tab badges). */
async function countByStatus(
  supabase: SupabaseClient,
  profileId: string,
  scope: AssignmentListScope,
  params: AssignmentListParams
): Promise<AssignmentListCounts | null> {
  const eqs = eqFiltersFor(profileId, scope, params);
  const pattern = searchPatternFor(params);
  const results = await Promise.all(
    COUNTED_STATUSES.map((status) => {
      let q = supabase
        .from(LIST_VIEW)
        .select('id', { count: 'exact', head: true })
        .is('deleted_at', null)
        .eq('effective_status', status);
      for (const [column, value] of eqs) q = q.eq(column, value);
      if (pattern) q = q.ilike('title', pattern);
      return q;
    })
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    logger.warn('[assignment-list-query] count error', { code: failed.error.code });
    return null;
  }
  const counts = emptyAssignmentCounts();
  COUNTED_STATUSES.forEach((status, i) => {
    counts[status] = results[i].count ?? 0;
  });
  counts.all = totalFor(counts, [...COUNTED_STATUSES]);
  return counts;
}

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
  const counts = await countByStatus(supabase, profileId, scope, params);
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
