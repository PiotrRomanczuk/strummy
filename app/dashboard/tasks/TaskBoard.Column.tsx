'use client';

import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { TaskRow } from '@/app/actions/tasks';
import { TaskBoardCard } from './TaskBoard.Card';
import { STATUS_KEY, type TaskStatus } from './task-board.constants';

type Props = {
  status: keyof typeof STATUS_KEY;
  tasks: TaskRow[];
  /** Phone: only the active tab's column is shown (`md:` shows all three). */
  isActive: boolean;
  onStatusChange: (id: string, status: TaskStatus) => void;
  onDelete: (id: string) => void;
};

/** One status column: eyebrow + count, then the cards or "no tasks". */
export function TaskBoardColumn({ status, tasks, isActive, onStatusChange, onDelete }: Props) {
  const t = useTranslations('Tasks');
  const name = t(`status.${STATUS_KEY[status]}`);

  return (
    <section aria-label={name} className={cn('md:block', isActive ? 'block' : 'hidden')}>
      <Card className="min-h-[160px] gap-3 p-4">
        <header className="flex items-center justify-between">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
            {name}
          </h2>
          <Badge variant="secondary">{tasks.length}</Badge>
        </header>
        {tasks.length === 0 ? (
          <p className="mt-6 text-center text-[13px] text-muted-foreground">{t('emptyColumn')}</p>
        ) : (
          <ul className="flex list-none flex-col gap-2">
            {tasks.map((task) => (
              <TaskBoardCard
                key={task.id}
                task={task}
                onStatusChange={onStatusChange}
                onDelete={onDelete}
              />
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}
