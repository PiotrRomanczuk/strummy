'use client';

import { ChevronDown, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { SongSelect } from '@/components/songs/song-picker';
import { Button, buttonVariants } from '@/components/ui/button';
import type { SongOption } from '@/lib/services/lesson-form-data';
import { cn } from '@/lib/utils';

import { useUnlinkFocus } from './useUnlinkFocus';

type Props = {
  /** 1-based position of the item, for the accessible names. */
  step: number;
  /** The linked exercise, if the item has one. */
  songId?: string;
  exercises?: SongOption[];
  disabled?: boolean;
  onChange: (songId: string | null) => void;
};

/** `shrink` undoes the button's `shrink-0`, so a long title can truncate. */
const TRIGGER_CLASS = cn(
  buttonVariants({ variant: 'link', size: 'sm' }),
  'min-w-0 shrink px-0 text-xs has-[>svg]:px-0 max-md:min-h-11'
);

/** The exercise link of one checklist step: add, change or remove it. The
 * picker is one element for both "add" and "change", so focus stays on it. */
export const ChecklistEditorExercise = (props: Props) => {
  const { step, songId, exercises = [], disabled, onChange } = props;
  const t = useTranslations('Assignments');
  const linked = exercises.find((exercise) => exercise.id === songId);
  const unlink = useUnlinkFocus(songId, () => onChange(null));
  const hasPicker = exercises.length > 0 && (!songId || Boolean(linked));
  if (!songId && !hasPicker) return null;

  return (
    // Size containment: a long title must not widen the form around the row.
    <div className="ml-[26px] flex min-w-0 items-center gap-1.5 [contain:inline-size]">
      {hasPicker && (
        <SongSelect
          songs={exercises}
          value={songId ?? ''}
          onChange={onChange}
          disabled={disabled}
          className={TRIGGER_CLASS}
          ariaLabel={songId ? undefined : t('checklistExerciseAddAriaLabel', { step })}
          kind="exercise"
          hasLevelFilter
        >
          <span className="truncate">
            {linked
              ? t('checklistExerciseShow', { title: linked.title })
              : t('checklistExerciseAdd')}
          </span>
          {linked && <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />}
        </SongSelect>
      )}
      {songId && !linked && (
        <span className="text-xs text-muted-foreground">{t('checklistExerciseUnavailable')}</span>
      )}
      {songId && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={unlink}
          disabled={disabled}
          aria-label={t('checklistExerciseRemoveAriaLabel', { step })}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  );
};
