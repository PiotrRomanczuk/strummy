'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';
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
      <ListPageHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        subtitle={t('subtitle')}
        action={isAdding ? undefined : { label: t('new'), onClick: () => setIsAdding(true) }}
      />
      {isAdding && <TaskBoardAddForm onAdd={add} onClose={() => setIsAdding(false)} />}

      <div role="tablist" aria-label={t('tabsLabel')} className="mt-4 flex gap-1 md:hidden">
        {TASK_STATUSES.map((status) => (
          <Button
            key={status}
            type="button"
            role="tab"
            aria-selected={status === activeStatus}
            variant={status === activeStatus ? 'outline' : 'ghost'}
            onClick={() => setActiveStatus(status)}
            className="flex-1"
          >
            {t(`status.${STATUS_KEY[status]}`)} · {tasks.filter((x) => x.status === status).length}
          </Button>
        ))}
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
