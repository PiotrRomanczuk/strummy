'use client';

import { useTranslations } from 'next-intl';
import { LYRICS_MAX_LENGTH } from '@/schemas/CommonSchema';

import { Textarea } from '@/components/ui/textarea';
import { Field } from './Field';

type Props = { value: string; onChange: (v: string) => void; error?: string };

/** Controlled monospace tablature editor (`songs.tab_notation`), shared by the
 * create and edit forms. Filled by the Ultimate Guitar import from "tabs" pages. */
export const SongFormFieldsTabs = ({ value, onChange, error }: Props) => {
  const t = useTranslations('Songs');

  return (
    <Field label={t('formTabsLabel')} hint={t('formTabsHint')} error={error} fieldId="tabs">
      <Textarea
        id="tabs"
        name="tab_notation"
        maxLength={LYRICS_MAX_LENGTH}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('formTabsPlaceholder')}
        className="min-h-[140px] resize-y font-mono text-xs leading-[1.7]"
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? 'error-tabs' : undefined}
      />
    </Field>
  );
};
