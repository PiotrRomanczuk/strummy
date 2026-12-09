'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { TaskRow } from '@/app/actions/tasks';
import { TaskBoardAddForm } from './TaskBoard.AddForm';
import { TaskBoardColumn } from './TaskBoard.Column';
import { STATUS_KEY, TASK_STATUSES } from './task-board.constants';
import { useTaskBoard } from './useTaskBoard';

type Props = {
  initialTasks: TaskRow[];
};

export const TaskBoard = ({ initialTasks }: Props) => {
  const t = useTranslations('Tasks');
  const { tasks, changeStatus, remove, add } = useTaskBoard(initialTasks);
  const [isAdding, setIsAdding] = useState(false);
  const [activeStatus, setActiveStatus] = useState<(typeof TASK_STATUSES)[number]>('OPEN');

  return (
    <div>
      <div className="mt-4 flex items-center justify-between gap-3 md:justify-end">
        {!isAdding && <Button onClick={() => setIsAdding(true)}>{t('new')}</Button>}
      </div>
      {isAdding && <TaskBoardAddForm onAdd={add} onClose={() => setIsAdding(false)} />}

      <div role="tablist" aria-label={t('tabsLabel')} className="mt-4 flex gap-1 md:hidden">
        {TASK_STATUSES.map((status) => {
          const isActive = status === activeStatus;
          const count = tasks.filter((x) => x.status === status).length;
          return (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveStatus(status)}
              className={cn(
                'min-h-11 flex-1 rounded-lg border px-2 text-[13px] focus-visible:outline-2 focus-visible:outline-[var(--gold)]',
                isActive
                  ? 'border-[var(--ink)] bg-[var(--card)] font-medium text-[var(--ink)]'
                  : 'border-[var(--rule)] text-[var(--ink-3)]'
              )}
            >
              {t(`status.${STATUS_KEY[status]}`)} · {count}
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {TASK_STATUSES.map((status) => (
          <TaskBoardColumn
            key={status}
            status={status}
            isActive={status === activeStatus}
            tasks={tasks.filter((x) => x.status === status)}
            onStatusChange={changeStatus}
            onDelete={remove}
          />
        ))}
      </div>
    </div>
  );
};
