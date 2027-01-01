'use client';

import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';
import { FieldMessage, Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { MAX_BPM, MIN_BPM, type PracticeFormErrors } from './practice-form.helpers';
import type { RepertoireSongOption } from './PracticeLogForm';
import { NO_SONG } from './usePracticeLogForm';

/** Radix Select reserves the empty string, so "no song" travels as this value. */
const NONE_VALUE = '__none__';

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
        <Select
          value={songId === NO_SONG ? NONE_VALUE : songId}
          onValueChange={(next) => onSongChange(next === NONE_VALUE ? NO_SONG : next)}
        >
          <SelectTrigger id="practice-song" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE_VALUE}>{t('noSongOption')}</SelectItem>
            {songs.map((s) => (
              <SelectItem key={s.songId} value={s.songId}>
                {s.title}
                {s.author ? ` — ${s.author}` : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {songId !== NO_SONG && <BpmField bpm={bpm} onChange={onBpmChange} error={error} />}
    </>
  );
}
