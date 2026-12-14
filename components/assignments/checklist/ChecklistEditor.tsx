'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { FieldMessage, Label } from '@/components/ui/label';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';
import { ChecklistEditorItem } from './ChecklistEditor.Item';

export const CHECKLIST_MAX_ITEMS = 20;

const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `c-${Math.random().toString(36).slice(2)}`;

type Props = {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
  disabled?: boolean;
  /** Ids of steps to flag as empty (set by the form after a failed submit). */
  invalidIds?: string[];
};

/** Teacher-facing checklist authoring: add / edit / reorder / remove sub-tasks. */
export const ChecklistEditor = ({ items, onChange, disabled, invalidIds = [] }: Props) => {
  const t = useTranslations('Assignments');
  const setText = (id: string, text: string) =>
    onChange(items.map((i) => (i.id === id ? { ...i, text } : i)));
  const remove = (id: string) => onChange(items.filter((i) => i.id !== id));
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

  return (
    <div className="mt-4 flex flex-col gap-1.5">
      <Label variant="field">{t('checklistEditorLabel')}</Label>
      {items.map((item, index) => (
        <ChecklistEditorItem
          key={item.id}
          item={item}
          index={index}
          isFirst={index === 0}
          isLast={index === items.length - 1}
          disabled={disabled}
          isInvalid={invalidIds.includes(item.id)}
          onTextChange={setText}
          onMoveUp={(i) => move(i, -1)}
          onMoveDown={(i) => move(i, 1)}
          onRemove={remove}
        />
      ))}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="mt-1 self-start"
        onClick={add}
        disabled={disabled || isFull}
      >
        {t('checklistEditorAddItemButton')}
      </Button>
      <FieldMessage className="mt-0">
        {isFull ? t('checklistEditorMaxItems') : t('checklistEditorLimitHint')}
      </FieldMessage>
    </div>
  );
};
