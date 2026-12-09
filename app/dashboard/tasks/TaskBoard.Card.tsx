'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import type { TaskRow } from '@/app/actions/tasks';
import { STATUS_KEY, TASK_STATUSES, type TaskStatus } from './task-board.constants';

type Props = {
  task: TaskRow;
  onStatusChange: (id: string, status: TaskStatus) => void;
  onDelete: (id: string) => void;
};

export function TaskBoardCard({ task, onStatusChange, onDelete }: Props) {
  const t = useTranslations('Tasks');

  return (
    <li className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] p-3 text-[14px] text-[var(--ink)]">
      <p className="m-0 break-words">{task.title}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <select
          aria-label={t('statusLabel', { title: task.title })}
          value={task.status}
          onChange={(e) => onStatusChange(task.id, e.target.value as TaskStatus)}
          className="h-9 w-40 rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2 text-[13px] text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--gold)] md:h-8"
        >
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`status.${STATUS_KEY[s]}`)}
            </option>
          ))}
        </select>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('deleteLabel', { title: task.title })}
          onClick={() => onDelete(task.id)}
        >
          {t('delete')}
        </Button>
      </div>
    </li>
  );
}
