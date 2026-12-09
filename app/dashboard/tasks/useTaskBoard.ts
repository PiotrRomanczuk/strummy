'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';

import { createTask, deleteTask, updateTask, type TaskRow } from '@/app/actions/tasks';
import { ERROR_KEY, type TaskStatus } from './task-board.constants';

/** Board state: every change shows at once and is rolled back, with a message, when refused. */
export function useTaskBoard(initialTasks: TaskRow[]) {
  const t = useTranslations('Tasks');
  const [tasks, setTasks] = useState<TaskRow[]>(initialTasks);

  const fail = (code: keyof typeof ERROR_KEY) => toast.error(t(`errors.${ERROR_KEY[code]}`));

  const changeStatus = async (id: string, status: TaskStatus) => {
    const before = tasks;
    setTasks((prev) => prev.map((x) => (x.id === id ? { ...x, status } : x)));
    const result = await updateTask(id, { status });
    if ('error' in result) {
      setTasks(before);
      fail(result.error);
      return;
    }
    setTasks((prev) => prev.map((x) => (x.id === id ? result.task : x)));
  };

  const remove = async (id: string) => {
    const before = tasks;
    setTasks((prev) => prev.filter((x) => x.id !== id));
    const result = await deleteTask(id);
    if ('error' in result) {
      setTasks(before);
      fail(result.error);
    }
  };

  /** Resolves true when the task was created, so the form knows whether to keep the text. */
  const add = async (title: string): Promise<boolean> => {
    const result = await createTask({ title, status: 'OPEN', priority: 'MEDIUM' });
    if ('error' in result) {
      fail(result.error);
      return false;
    }
    setTasks((prev) => [result.task, ...prev]);
    return true;
  };

  return { tasks, changeStatus, remove, add };
}
