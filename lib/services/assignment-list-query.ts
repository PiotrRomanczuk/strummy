import type { SupabaseClient } from '@supabase/supabase-js';

import { logger } from '@/lib/logger';
import type { AssignmentStatus } from '@/schemas/AssignmentSchema';
import {
  ASSIGNMENTS_PAGE_SIZE,
  emptyAssignmentCounts,
  type AssignmentListCounts,
  type AssignmentListParams,
  type AssignmentTab,
} from '@/lib/services/assignment-list-params';

/**
 * Database side of the assignments list (`public.assignment_list_items`, a
 * security-invoker view over `assignments` that adds `effective_status` and
 * ordering ranks). Filters, counts, sorting and paging all run in Postgres; the
 * helpers here only decide WHICH filters and orderings to apply.
 */

export type AssignmentListScope = 'student' | 'teacher' | 'admin';

export const COUNTED_STATUSES: readonly AssignmentStatus[] = [
  'not_started',
  'in_progress',
  'completed',
  'overdue',
  'cancelled',
];

const TAB_STATUSES: Record<AssignmentTab, readonly AssignmentStatus[]> = {
  open: ['not_started', 'in_progress', 'overdue'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};

/** Effective statuses the list shows: the tab's group, narrowed by `status`. */
export const statusesFor = (params: AssignmentListParams): AssignmentStatus[] => {
  const byTab = params.tab ? [...TAB_STATUSES[params.tab]] : [...COUNTED_STATUSES];
  return params.status ? byTab.filter((s) => s === params.status) : byTab;
};

/** Rows matching the filter, computed from the per-status counts. */
export const totalFor = (counts: AssignmentListCounts, statuses: AssignmentStatus[]): number =>
  statuses.reduce((sum, s) => sum + counts[s], 0);

/** Clamp the requested page into 1…totalPages (a stale bookmark shows the last real page). */
export const pageWindow = (requested: number, total: number) => {
  const totalPages = Math.max(1, Math.ceil(total / ASSIGNMENTS_PAGE_SIZE));
  const safe = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const page = Math.min(safe, totalPages);
  const from = (page - 1) * ASSIGNMENTS_PAGE_SIZE;
  return { page, totalPages, from, to: from + ASSIGNMENTS_PAGE_SIZE - 1 };
};

/** `%` and `_` are ilike wildcards; a search for "50%" means the text, not a pattern. */
export const escapeLike = (text: string): string => text.replace(/[\\%_]/g, (c) => `\\${c}`);

type Order = { column: string; ascending: boolean; nullsFirst?: boolean };

/**
 * Orderings for a sort param. Default "needs attention": overdue first, then the
 * soonest due date (undated last), then newest. `id` last keeps pages stable.
 */
export const ordersFor = (params: AssignmentListParams): Order[] => {
  const tail: Order = { column: 'id', ascending: true };
  if (!params.sort) {
    return [
      { column: 'attention_rank', ascending: true },
      { column: 'due_date', ascending: true, nullsFirst: false },
      { column: 'created_at', ascending: false },
      tail,
    ];
  }
  const ascending = params.dir !== 'desc';
  if (params.sort === 'status') return [{ column: 'status_rank', ascending }, tail];
  // Undated rows sort as "latest", so they come last ascending, first descending.
  if (params.sort === 'due_date')
    return [{ column: 'due_date', ascending, nullsFirst: !ascending }, tail];
  return [{ column: params.sort, ascending }, tail];
};

/** Equality filters for scope and student, shared by the page query and every count. */
export const eqFiltersFor = (
  profileId: string,
  scope: AssignmentListScope,
  params: AssignmentListParams
): Array<[column: string, value: string]> => {
  const filters: Array<[string, string]> = [];
  if (scope === 'student') filters.push(['student_id', profileId]);
  if (scope === 'teacher') filters.push(['teacher_id', profileId]);
  if (scope !== 'student' && params.studentId) filters.push(['student_id', params.studentId]);
  return filters;
};

/** ilike pattern for the title search, or null when there is no search. */
export const searchPatternFor = (params: AssignmentListParams): string | null =>
  params.search ? `%${escapeLike(params.search)}%` : null;

/** Per-effective-status counts over the scope + student + search filter (tab badges). */
export async function countByStatus(
  supabase: SupabaseClient,
  view: string,
  profileId: string,
  scope: AssignmentListScope,
  params: AssignmentListParams
): Promise<AssignmentListCounts | null> {
  const eqs = eqFiltersFor(profileId, scope, params);
  const pattern = searchPatternFor(params);
  const results = await Promise.all(
    COUNTED_STATUSES.map((status) => {
      let q = supabase
        .from(view)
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
