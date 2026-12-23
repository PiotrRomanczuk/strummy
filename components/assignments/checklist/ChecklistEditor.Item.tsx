'use client';

import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';
import { FieldMessage } from '@/components/ui/label';
import type { SongOption } from '@/lib/services/lesson-form-data';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';
import { ChecklistEditorControls } from './ChecklistEditor.Controls';
import { ChecklistEditorExercise } from './ChecklistEditor.Exercise';

type Props = {
  item: ChecklistItem;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  disabled?: boolean;
  /** The step is empty after a failed submit. */
  isInvalid?: boolean;
  onTextChange: (id: string, text: string) => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onRemove: (id: string) => void;
  exercises?: SongOption[];
  onExerciseChange: (id: string, songId: string | null) => void;
};

/** Single editable row within ChecklistEditor: text input + reorder/remove controls. */
export const ChecklistEditorItem = ({
  item,
  index,
  isFirst,
  isLast,
  disabled,
  isInvalid = false,
  onTextChange,
  onMoveUp,
  onMoveDown,
  onRemove,
  exercises,
  onExerciseChange,
}: Props) => {
  const t = useTranslations('Assignments');
  const errorId = `step-error-${item.id}`;

  return (
    <div data-checklist-item>
      <div className="flex items-center gap-1.5">
        <span className="w-5 shrink-0 text-center font-mono text-xs text-muted-foreground">
          {index + 1}
        </span>
        <Input
          id={`step-${item.id}`}
          className="flex-1"
          value={item.text}
          maxLength={200}
          placeholder={t('checklistEditorStepPlaceholder', { step: index + 1 })}
          onChange={(e) => onTextChange(item.id, e.target.value)}
          disabled={disabled}
          aria-label={t('checklistEditorItemAriaLabel', { step: index + 1 })}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? errorId : undefined}
        />
        <ChecklistEditorControls
          isFirst={isFirst}
          isLast={isLast}
          disabled={disabled}
          onMoveUp={() => onMoveUp(index)}
          onMoveDown={() => onMoveDown(index)}
          onRemove={() => onRemove(item.id)}
        />
      </div>
      {isInvalid && (
        <FieldMessage tone="error" id={errorId} role="alert" className="mt-1 ml-[26px]">
          {t('checklistEditorEmptyStepError')}
        </FieldMessage>
      )}
      <ChecklistEditorExercise
        step={index + 1}
        songId={item.song_id}
        exercises={exercises}
        disabled={disabled}
        onChange={(songId) => onExerciseChange(item.id, songId)}
      />
    </div>
  );
};
