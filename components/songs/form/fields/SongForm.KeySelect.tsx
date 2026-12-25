'use client';

import { useTranslations } from 'next-intl';

import { MusicKeyEnum } from '@/schemas/CommonSchema';

import { songSelectClass } from '../song-form.styles';

const MAJOR_KEYS = MusicKeyEnum.options.filter((key) => !key.endsWith('m'));
const MINOR_KEYS = MusicKeyEnum.options.filter((key) => key.endsWith('m'));

/** Mockup key select: gold, mono, with Major / Minor option groups. */
export const SongFormKeySelect = ({
  value,
  onChange,
  hasError,
}: {
  value: string;
  onChange: (v: string) => void;
  hasError?: boolean;
}) => {
  const t = useTranslations('Songs');
  return (
    <select
      id="key"
      name="key"
      className={`${songSelectClass} font-mono`}
      aria-invalid={hasError || undefined}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-describedby={hasError ? 'error-key' : undefined}
    >
      {/* Unknown is a real answer: the song is saved with key = null instead of
          a made-up "C" (the old default). */}
      <option value="">{t('formKeyUnknown')}</option>
      <optgroup label={t('formKeyGroupMajor')}>
        {MAJOR_KEYS.map((k) => (
          <option key={k} value={k}>
            {k}
          </option>
        ))}
      </optgroup>
      <optgroup label={t('formKeyGroupMinor')}>
        {MINOR_KEYS.map((k) => (
          <option key={k} value={k}>
            {k}
          </option>
        ))}
      </optgroup>
    </select>
  );
};
