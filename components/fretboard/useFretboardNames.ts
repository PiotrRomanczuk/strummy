'use client';

import { useCallback, useMemo, useState } from 'react';

import { useLocale } from 'next-intl';

import {
  chordIntervalLabels,
  formatNote,
  getIntervalName,
  getSemitoneDistance,
  nameNotes,
  prefersFlats,
  scaleIntervalLabels,
  spellNote,
  type IntervalLabels,
  type NoteName,
  type NoteNaming,
} from '@/lib/music-theory';

import type { FretMode } from './fretboard.helpers';

export interface FretboardNames {
  /** Sharps or flats for the root and notes outside the overlay. */
  useFlats: boolean;
  /** null hands the choice back to the key. */
  setUseFlats: (value: boolean | null) => void;
  /** The hand-picked values only (null = automatic), for links and presets. */
  flatsChoice: boolean | null;
  namingChoice: NoteNaming | null;
  /** English (B, Bb) or Polish (H, B) note names. */
  naming: NoteNaming;
  setNaming: (value: NoteNaming | null) => void;
  /** A note as written in the current key: Bb in F major, E# in F# major. */
  noteName: (note: NoteName) => string;
  /** A key button: no key around it, only the sharps/flats choice. */
  keyName: (note: NoteName) => string;
  /** R, b3, #4, bb7 … by scale degree or chord tone. */
  intervalName: (semitones: number) => string;
}

interface NamesInput {
  fbKey: NoteName;
  mode: FretMode;
  scaleKey: string;
  chordKey: string;
  activeNotes: NoteName[];
  initialFlats: boolean | null;
  initialNaming: NoteNaming | null;
}

const NO_LABELS: IntervalLabels = new Map();

/** Interval names of whatever the board shows: scale degrees or chord tones. */
function overlayLabels(mode: FretMode, scaleKey: string, chordKey: string): IntervalLabels {
  if (mode === 'scale') return scaleIntervalLabels(scaleKey);
  if (mode === 'chord') return chordIntervalLabels(chordKey);
  return NO_LABELS;
}

/**
 * How the fretboard names things. Flats follow the key until the user picks
 * one (the ♯/♭ switch), and a Polish interface starts with H names.
 */
export function useFretboardNames({
  fbKey,
  mode,
  scaleKey,
  chordKey,
  activeNotes,
  initialFlats,
  initialNaming,
}: NamesInput): FretboardNames {
  const locale = useLocale();
  const [flatsChoice, setUseFlats] = useState<boolean | null>(initialFlats);
  const [namingChoice, setNaming] = useState<NoteNaming | null>(initialNaming);
  const naming = namingChoice ?? (locale === 'pl' ? 'pl' : 'en');
  const overlayKey = mode === 'scale' ? scaleKey : chordKey;
  const useFlats = flatsChoice ?? (mode !== 'off' && prefersFlats(fbKey, mode, overlayKey));

  const labels = useMemo(() => overlayLabels(mode, scaleKey, chordKey), [mode, scaleKey, chordKey]);

  const intervalName = useCallback(
    (semitones: number) => labels.get(semitones) ?? getIntervalName(semitones),
    [labels]
  );

  const keyName = useCallback(
    (note: NoteName) => nameNotes(formatNote(note, useFlats), naming),
    [useFlats, naming]
  );

  const noteName = useCallback(
    (note: NoteName) => {
      const semitones = getSemitoneDistance(fbKey, note);
      const label = activeNotes.includes(note) ? labels.get(semitones) : undefined;
      const written = label
        ? spellNote(formatNote(fbKey, useFlats), semitones, label)
        : formatNote(note, useFlats);
      return nameNotes(written, naming);
    },
    [fbKey, activeNotes, labels, useFlats, naming]
  );

  return {
    useFlats,
    setUseFlats,
    flatsChoice,
    naming,
    setNaming,
    namingChoice,
    noteName,
    keyName,
    intervalName,
  };
}
