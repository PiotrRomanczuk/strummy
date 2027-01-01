'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { toggleChecklistItemAction } from '@/app/actions/assignment-checklist';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { ChecklistExercise } from '@/lib/services/checklist-exercises';
import { applyChecklistToggle, type ChecklistItem } from '@/schemas/AssignmentSchema';
import { ChecklistExerciseTab } from './ChecklistView.Exercise';

type Props = {
  assignmentId: string;
  items: ChecklistItem[];
  canToggle: boolean;
  /** Exercises linked from items via `song_id`; unresolved ids render as plain items. */
  exercises?: ChecklistExercise[];
};

/** Read/tick view of a checklist. Ticking routes through the server action
 * (student → SECURITY DEFINER RPC; teacher/admin → owned update). Optimistic
 * with rollback and a message when the save fails. */
export const ChecklistView = ({
  assignmentId,
  items: initial,
  canToggle,
  exercises = [],
}: Props) => {
  const exerciseById = new Map(exercises.map((e) => [e.id, e]));
  const router = useRouter();
  const t = useTranslations('Assignments');
  const [items, setItems] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [hasError, setHasError] = useState(false);

  const toggle = (id: string, done: boolean) => {
    if (!canToggle || pending) return;
    const prev = items;
    setItems(applyChecklistToggle(items, id, done));
    setHasError(false);
    startTransition(async () => {
      const res = await toggleChecklistItemAction(assignmentId, id, done).catch(() => null);
      if (!res || 'error' in res) {
        setItems(prev);
        setHasError(true);
        return;
      }
      router.refresh();
    });
  };

  if (items.length === 0) return null;
  const done = items.filter((i) => i.done).length;
  const pct = Math.round((done / items.length) * 100);

  return (
    <div>
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((item) => (
          <li key={item.id}>
            {/* Whole row is the tap target (≥ 44px on a phone). */}
            <Label
              className={cn(
                'flex items-start gap-2.5 py-2 text-sm max-md:min-h-11',
                canToggle && !pending ? 'cursor-pointer' : 'cursor-default'
              )}
            >
              <Checkbox
                checked={item.done}
                disabled={!canToggle || pending}
                onCheckedChange={(value) => toggle(item.id, value === true)}
                className="mt-0.5"
              />
              <span className={cn(item.done && 'text-muted-foreground line-through')}>
                {item.text}
              </span>
            </Label>
            <ChecklistExerciseTab
              exercise={item.song_id ? exerciseById.get(item.song_id) : undefined}
            />
          </li>
        ))}
      </ul>
      <p className="mt-2 font-mono text-[11.5px] text-muted-foreground">
        {t('checklistProgressSummary', { done, total: items.length, pct })}
      </p>
      {hasError && (
        <p role="alert" className="mt-2 text-[12.5px] text-destructive">
          {t('checklistRollbackError')}
        </p>
      )}
    </div>
  );
};
