'use client';

import { useTranslations } from 'next-intl';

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
    <section
      aria-label={name}
      className={cn(
        'min-h-[160px] flex-col gap-3 rounded-[14px] border border-[var(--rule)] bg-[var(--paper)] p-4 md:flex',
        isActive ? 'flex' : 'hidden'
      )}
    >
      <header className="flex items-center justify-between">
        <h2 className="m-0 font-[family-name:var(--mono)] text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink-3)]">
          {name}
        </h2>
        <span className="rounded-full bg-[var(--gold-tint)] px-2 py-0.5 text-[12px] text-[var(--ink-2)]">
          {tasks.length}
        </span>
      </header>
      {tasks.length === 0 ? (
        <p className="m-0 mt-6 text-center text-[13px] text-[var(--ink-3)]">{t('emptyColumn')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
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
    </section>
  );
}
