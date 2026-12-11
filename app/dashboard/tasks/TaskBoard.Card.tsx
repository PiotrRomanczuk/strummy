'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
    <li>
      <Card className="gap-2 p-3 text-sm">
        <p className="break-words">{task.title}</p>
        <div className="flex items-center justify-between gap-2">
          <Select
            value={task.status}
            onValueChange={(value) => onStatusChange(task.id, value as TaskStatus)}
          >
            <SelectTrigger
              size="sm"
              aria-label={t('statusLabel', { title: task.title })}
              className="w-40"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`status.${STATUS_KEY[s]}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
      </Card>
    </li>
  );
}
