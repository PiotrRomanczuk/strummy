'use client';

import { useTranslations } from 'next-intl';

import type { SongLevel } from '@/components/shared/level-label.helpers';

import { Textarea } from '@/components/ui/textarea';
import { Field } from './Field';
import { SongNotesAI } from '@/components/songs/form/fields/SongNotesAI';
import { SHOW_AI_FEATURES } from '@/lib/config/features';

type Props = {
  notes: string;
  notesError?: string;
  pending: boolean;
  songData: {
    title: string;
    author: string;
    level?: SongLevel;
    key: string;
    chords: string;
    tempo: number | null;
    capo_fret: number | null;
    strumming_pattern: string;
  };
  onNotes: (v: string) => void;
};

/** Teaching notes — the Generate / Enhance buttons sit in the label row, as in the mockup. */
export const SongFormFieldsNotes = ({ notes, notesError, pending, songData, onNotes }: Props) => {
  const t = useTranslations('Songs');

  return (
    <Field
      label={t('formLabelTeachingNotes')}
      error={notesError}
      hint={`${notes.length} / 4000`}
      fieldId="notes"
      labelAction={
        SHOW_AI_FEATURES ? (
          <SongNotesAI
            songData={songData}
            currentNotes={notes}
            onNotesGenerated={onNotes}
            disabled={pending}
          />
        ) : undefined
      }
    >
      <Textarea
        id="notes"
        name="notes"
        maxLength={4000}
        placeholder={
          SHOW_AI_FEATURES ? t('formNotesPlaceholderWithAi') : t('formNotesPlaceholderNoAi')
        }
        className="min-h-[100px] resize-y"
        value={notes}
        onChange={(e) => onNotes(e.target.value)}
        aria-invalid={Boolean(notesError) || undefined}
        aria-describedby={notesError ? 'error-notes' : undefined}
      />
    </Field>
  );
};
