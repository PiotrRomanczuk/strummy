'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { FieldMessage, Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

import { RepertoireRowDifficulty } from './RepertoireRow.Difficulty';

type Props = {
  entryId: string;
  notes: string;
  onNotesChange: (value: string) => void;
  difficulty: number | '';
  onDifficultyChange: (value: number | '') => void;
  onSave: () => void;
  isPending: boolean;
  /** True after a failed save: a fixed Polish sentence, never the server text. */
  hasError: boolean;
};

/**
 * The notes + difficulty panel behind a repertoire row's toggle (design v2
 * 1a/1b). The row owns the state and the save call; this owns the form.
 */
export const RepertoireRowEditor = ({
  entryId,
  notes,
  onNotesChange,
  difficulty,
  onDifficultyChange,
  onSave,
  isPending,
  hasError,
}: Props) => {
  const t = useTranslations('Repertoire');
  const notesId = `notes-${entryId}`;

  return (
    <div className="grid gap-4 bg-[var(--paper)] px-5 pb-[18px] pt-1 md:grid-cols-[1fr_auto_auto] md:items-end md:gap-6 md:pt-4">
      <div className="grid gap-1.5">
        <Label htmlFor={notesId}>{t('notesLabel')}</Label>
        <Textarea
          id={notesId}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          rows={2}
          placeholder={t('notesPlaceholder')}
          aria-invalid={hasError || undefined}
          className="min-h-14 resize-y"
        />
      </div>

      <RepertoireRowDifficulty
        labelId={`${notesId}-difficulty`}
        value={difficulty}
        onChange={onDifficultyChange}
      />

      <div className="grid gap-1.5">
        <Button type="button" loading={isPending} onClick={onSave}>
          {t('saveButton')}
        </Button>
      </div>

      {hasError && (
        <FieldMessage tone="error" role="alert" className="m-0 md:col-span-3">
          {t('saveError')}
        </FieldMessage>
      )}
    </div>
  );
};
