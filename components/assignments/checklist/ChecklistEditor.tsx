'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { FieldMessage, Label } from '@/components/ui/label';
import type { SongOption } from '@/lib/services/lesson-form-data';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';
import { ChecklistEditorItem } from './ChecklistEditor.Item';
import { useChecklistEditor } from './useChecklistEditor';

export { CHECKLIST_MAX_ITEMS } from './useChecklistEditor';

type Props = {
  items: ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
  disabled?: boolean;
  /** Ids of steps to flag as empty (set by the form after a failed submit). */
  invalidIds?: string[];
  /** Exercises a step can link to; without them no step offers to add one. */
  exercises?: SongOption[];
};

/** Teacher-facing checklist authoring: add / edit / reorder / remove sub-tasks. */
export const ChecklistEditor = (props: Props) => {
  const { items, disabled, invalidIds = [], exercises } = props;
  const t = useTranslations('Assignments');
  const edit = useChecklistEditor(props);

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
          onTextChange={edit.setText}
          onMoveUp={(i) => edit.move(i, -1)}
          onMoveDown={(i) => edit.move(i, 1)}
          onRemove={edit.remove}
          exercises={exercises}
          onExerciseChange={edit.setExercise}
        />
      ))}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="mt-1 self-start"
        onClick={edit.add}
        disabled={disabled || edit.isFull}
      >
        {t('checklistEditorAddItemButton')}
      </Button>
      <FieldMessage className="mt-0">
        {edit.isFull ? t('checklistEditorMaxItems') : t('checklistEditorLimitHint')}
      </FieldMessage>
    </div>
  );
};
