'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { songChipBoxClass } from '../song-form.styles';

type Beat = 'D' | 'U' | '-';

const CYCLE: Record<Beat, Beat> = { D: 'U', U: '-', '-': 'D' };
const MAX_BEATS = 16;

/** Parse the DB's space-separated `strumming_pattern` string into beats. */
export const parseStrummingPattern = (value: string): Beat[] =>
  value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t): Beat => (t === 'D' || t === 'U' ? t : '-'))
    .slice(0, MAX_BEATS);

const BEAT_LABEL_KEYS: Record<Beat, 'formBeatDown' | 'formBeatUp' | 'formBeatRest'> = {
  D: 'formBeatDown',
  U: 'formBeatUp',
  '-': 'formBeatRest',
};

const beatClass = (beat: Beat): string =>
  `grid size-6 cursor-pointer place-items-center rounded-md font-mono text-[11px] font-semibold ${
    beat === 'D'
      ? 'bg-foreground text-background dark:bg-primary dark:text-primary-foreground'
      : beat === 'U'
        ? 'bg-[var(--gold-2)] text-white'
        : 'border border-dashed border-input text-muted-foreground'
  }`;

type BeatBoxProps = { beat: Beat; onClick: () => void; label: string };

/** One beat: 24px tile on desktop, 44pt on phones (`.ui-tap`). */
const BeatBox = ({ beat, onClick, label }: BeatBoxProps) => (
  <button
    type="button"
    onClick={onClick}
    className={`ui-tap ${beatClass(beat)}`}
    aria-label={label}
  >
    {beat === '-' ? '·' : beat}
  </button>
);

type Props = { value: string; onChange: (v: string) => void };

/** Visual strumming-pattern editor: click a beat to cycle Down → Up → rest;
 * +/− add or remove beats. Serialises to the space-separated `strumming_pattern`
 * string (e.g. "D D U - U D"). */
export const SongFormFieldsStrumming = ({ value, onChange }: Props) => {
  const t = useTranslations('Songs');
  const beats = parseStrummingPattern(value);
  const commit = (next: Beat[]) => onChange(next.join(' '));
  const cycle = (index: number) => commit(beats.map((b, i) => (i === index ? CYCLE[b] : b)));
  const add = () => commit([...beats, 'D' as Beat].slice(0, MAX_BEATS));
  const removeLast = () => commit(beats.slice(0, -1));

  return (
    <div className={`${songChipBoxClass} gap-1`}>
      {beats.length === 0 && (
        <span className="font-mono text-xs text-muted-foreground">
          {t('formStrummingEmptyHint')}
        </span>
      )}
      {beats.map((beat, i) => (
        <BeatBox
          key={i}
          beat={beat}
          onClick={() => cycle(i)}
          label={t('formBeatAriaLabel', { number: i + 1, state: t(BEAT_LABEL_KEYS[beat]) })}
        />
      ))}
      <div className="ml-auto flex gap-1">
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          onClick={removeLast}
          disabled={beats.length === 0}
          className="ui-tap"
          aria-label={t('formRemoveLastBeatAria')}
        >
          −
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          onClick={add}
          disabled={beats.length >= MAX_BEATS}
          className="ui-tap"
          aria-label={t('formAddBeatAria')}
        >
          +
        </Button>
      </div>
    </div>
  );
};
