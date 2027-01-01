export type {
  AssignmentRow,
  AssignmentListCounts,
  AssignmentListParams,
  AssignmentListResult,
  AssignmentSortField,
} from '@/lib/services/assignment-list-params';
export { parseAssignmentListParams } from '@/lib/services/assignment-list-params';
export type { AssignmentListScope } from '@/lib/services/assignment-list-query';
// The list query runs in the database; tested by assignments-list-db.rls.test.ts.
export { getAssignmentsList } from '@/lib/services/assignments-list-db';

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
