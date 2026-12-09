'use client';

import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';
import { FieldMessage, Label } from '@/components/ui/label';

import { MAX_BPM, MIN_BPM, type PracticeFormErrors } from './practice-form.helpers';
import type { RepertoireSongOption } from './PracticeLogForm';
import { NO_SONG } from './usePracticeLogForm';

type Props = {
  songs: RepertoireSongOption[];
  songId: string;
  onSongChange: (id: string) => void;
  bpm: number | '';
  onBpmChange: (value: number | '') => void;
  error?: PracticeFormErrors['bpm'];
};

type BpmProps = {
  bpm: number | '';
  onChange: (value: number | '') => void;
  error?: PracticeFormErrors['bpm'];
};

function BpmField({ bpm, onChange, error }: BpmProps) {
  const t = useTranslations('Practice');

  return (
    <div className="grid gap-2">
      <Label htmlFor="practice-bpm">
        {t('bpmLabel')}{' '}
        <span className="font-normal text-muted-foreground">{t('optionalLabel')}</span>
      </Label>
      <Input
        id="practice-bpm"
        type="number"
        min={MIN_BPM}
        max={MAX_BPM}
        inputMode="numeric"
        value={bpm}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        placeholder={t('bpmPlaceholder')}
        className="w-36"
      />
      {error && (
        <FieldMessage tone="error" role="alert" className="mt-0">
          {t(error)}
        </FieldMessage>
      )}
    </div>
  );
}

/** Song select (optional) and, once a song is picked, the BPM field. */
export function PracticeLogFormSong({
  songs,
  songId,
  onSongChange,
  bpm,
  onBpmChange,
  error,
}: Props) {
  const t = useTranslations('Practice');

  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor="practice-song">
          {t('songLabel')}{' '}
          <span className="font-normal text-muted-foreground">{t('optionalLabel')}</span>
        </Label>
        <select
          id="practice-song"
          value={songId}
          onChange={(e) => onSongChange(e.target.value)}
          className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 md:text-sm dark:bg-input/30"
        >
          <option value={NO_SONG}>{t('noSongOption')}</option>
          {songs.map((s) => (
            <option key={s.songId} value={s.songId}>
              {s.title}
              {s.author ? ` — ${s.author}` : ''}
            </option>
          ))}
        </select>
      </div>

      {songId !== NO_SONG && <BpmField bpm={bpm} onChange={onBpmChange} error={error} />}
    </>
  );
}
