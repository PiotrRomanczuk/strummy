'use client';

import type { SongOption } from '@/lib/services/lesson-form-data';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';

import { withExercise } from './checklist-exercise.helpers';

export const CHECKLIST_MAX_ITEMS = 20;

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `c-${Math.random().toString(36).slice(2)}`;

type Args = {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
  exercises?: SongOption[];
};

/** The list edits behind <ChecklistEditor />. */
export const useChecklistEditor = ({ items, onChange, exercises }: Args) => {
  const update = (id: string, change: (item: ChecklistItem) => ChecklistItem) =>
    onChange(items.map((i) => (i.id === id ? change(i) : i)));
  const isFull = items.length >= CHECKLIST_MAX_ITEMS;

  const add = () => {
    if (isFull) return;
    onChange([...items, { id: newId(), text: '', done: false }]);
  };
  const move = (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= items.length) return;
    const copy = [...items];
    [copy[index], copy[j]] = [copy[j], copy[index]];
    onChange(copy);
  };

  return {
    isFull,
    add,
    move,
    remove: (id: string) => onChange(items.filter((i) => i.id !== id)),
    setText: (id: string, text: string) => update(id, (i) => ({ ...i, text })),
    setExercise: (id: string, songId: string | null) =>
      update(id, (i) => withExercise(i, songId, exercises)),
  };
};
