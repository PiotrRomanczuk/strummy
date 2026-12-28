'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ALL_CHORD_NAMES } from '@/lib/music-theory/chord-voicings';
import { songChipBoxClass } from '../song-form.styles';

/** Parses the DB's comma-separated `chords` string into a chip list; older songs hold it in braces, "{G,e,b,C}". */
export const parseChordsString = (chords: string): string[] =>
  chords
    .replace(/[{}"]/g, '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);

type Props = {
  chords: string[];
  onChange: (chords: string[]) => void;
};

/** Claude Design chord strip: chips inline, then a "+" entry that autocompletes
 * against the curated voicing set. Click a chip to remove it. */
export const SongFormFieldsChords = ({ chords, onChange }: Props) => {
  const t = useTranslations('Songs');
  const [draft, setDraft] = useState('');

  const addChord = () => {
    const name = draft.trim();
    if (!name || chords.includes(name)) return;
    onChange([...chords, name]);
    setDraft('');
  };
  const removeChord = (name: string) => onChange(chords.filter((c) => c !== name));

  return (
    <div className={songChipBoxClass}>
      <datalist id="song-chord-suggestions">
        {ALL_CHORD_NAMES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {chords.map((name) => (
        <button
          type="button"
          key={name}
          onClick={() => removeChord(name)}
          aria-label={t('formRemoveChordAria', { name })}
          title={t('formRemoveChordAria', { name })}
          className="ui-tap min-h-8 cursor-pointer rounded-full bg-foreground px-3 font-mono text-[11.5px] font-medium text-background dark:bg-primary dark:text-primary-foreground"
        >
          {name} <span aria-hidden="true">×</span>
        </button>
      ))}
      <span
        className={`flex min-w-[70px] flex-1 items-center gap-1 ${
          chords.length > 0 ? 'border-l border-input pl-2' : ''
        }`}
      >
        <button
          type="button"
          onClick={addChord}
          aria-label={t('formAddChordButton')}
          className="ui-tap cursor-pointer font-mono text-[13px] text-muted-foreground"
        >
          +
        </button>
        <input
          list="song-chord-suggestions"
          className="ui-bare-datalist min-w-0 flex-1 bg-transparent font-mono text-xs outline-none"
          value={draft}
          placeholder={chords.length === 0 ? t('formChordPlaceholder') : ''}
          aria-label={t('formChordsLabel')}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={addChord}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ' || e.key === ',') {
              e.preventDefault();
              addChord();
            }
          }}
        />
      </span>
    </div>
  );
};
