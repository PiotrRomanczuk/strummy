'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

type Props = {
  isFirst: boolean;
  isLast: boolean;
  disabled?: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
};

/** Reorder / remove buttons at the end of a checklist editor row. */
export const ChecklistEditorControls = ({ isFirst, isLast, disabled, ...on }: Props) => {
  const t = useTranslations('Assignments');
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={on.onMoveUp}
        disabled={disabled || isFirst}
        aria-label={t('checklistEditorMoveUpAriaLabel')}
      >
        ↑
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={on.onMoveDown}
        disabled={disabled || isLast}
        aria-label={t('checklistEditorMoveDownAriaLabel')}
      >
        ↓
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="text-destructive"
        onClick={on.onRemove}
        disabled={disabled}
        aria-label={t('checklistEditorRemoveAriaLabel')}
      >
        ×
      </Button>
    </>
  );
};
