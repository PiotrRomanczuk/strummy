import type { Database } from '@/types/database.types';
import type { TaskErrorCode } from '@/app/actions/tasks';

export type TaskStatus = Database['public']['Enums']['task_status'];

/** Board columns, left to right; the key of each is also its i18n key. */
export const TASK_STATUSES = ['OPEN', 'IN_PROGRESS', 'COMPLETED'] as const satisfies TaskStatus[];

export const STATUS_KEY: Record<(typeof TASK_STATUSES)[number], 'open' | 'inProgress' | 'done'> = {
  OPEN: 'open',
  IN_PROGRESS: 'inProgress',
  COMPLETED: 'done',
};

/** Every refusal code of the task actions has its own text under `Tasks.errors.*`. */
export const ERROR_KEY: Record<TaskErrorCode, TaskErrorCode> = {
  unauthorized: 'unauthorized',
  demo: 'demo',
  invalid: 'invalid',
  not_found: 'not_found',
  failed: 'failed',
};
