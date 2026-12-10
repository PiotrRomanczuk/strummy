'use client';

import { useTranslations } from 'next-intl';
import { LYRICS_MAX_LENGTH } from '@/schemas/CommonSchema';

import { Textarea } from '@/components/ui/textarea';
import { Field } from './Field';

type Props = { value: string; onChange: (v: string) => void; error?: string };

/** Controlled monospace lyrics-with-chords editor, shared by the create and edit
 * song forms. Chords typed above the lyrics align because the font is monospace. */
export const SongFormFieldsLyrics = ({ value, onChange, error }: Props) => {
  const t = useTranslations('Songs');

  return (
    <Field
      label={t('formLyricsWithChordsLabel')}
      hint={t('formLyricsHint')}
      error={error}
      fieldId="lyrics"
    >
      <Textarea
        id="lyrics"
        name="lyrics_with_chords"
        maxLength={LYRICS_MAX_LENGTH}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('formLyricsPlaceholder')}
        className="min-h-[140px] resize-y font-mono text-xs leading-[1.7]"
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? 'error-lyrics' : undefined}
      />
    </Field>
  );
};
