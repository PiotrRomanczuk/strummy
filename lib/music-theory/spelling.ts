import { CHORD_DEFINITIONS } from './chords';
import { getIntervalName, getNoteIndex, noteFromIndex, type NoteName } from './notes';
import { SCALE_DEFINITIONS } from './scales';

/**
 * Spelling: the names a student reads in notation, not just the twelve pitch
 * classes. Lydian has a #4 (not b5), an augmented chord a #5, F major a Bb,
 * F# major an E#. Intervals are named by scale degree or chord tone, and each
 * note takes the letter its degree implies.
 */

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const LETTER_PITCH = [0, 2, 4, 5, 7, 9, 11];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const ACCIDENTALS: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 0: '', 1: '#', 2: '##' };

/** Semitones above the root (0–11) → interval label (R, b3, #4, bb7, 9 …). */
export type IntervalLabels = ReadonlyMap<number, string>;

/** Chord tones the plain semitone names get wrong. */
const CHORD_TONES: Record<string, Record<number, string>> = {
  augmented: { 8: '#5' },
  dim7: { 9: 'bb7' },
  add9: { 2: '9' },
};

/** Seven-note scales are named by degree; the rest by their usual names (blues b5). */
export function scaleIntervalLabels(scaleKey: string): IntervalLabels {
  const intervals = SCALE_DEFINITIONS[scaleKey]?.intervals ?? [];
  if (intervals.length !== 7) return new Map(intervals.map((s) => [s, getIntervalName(s)]));
  return new Map(
    intervals.map((s, i) => [s, i === 0 ? 'R' : `${ACCIDENTALS[s - MAJOR[i]] ?? ''}${i + 1}`])
  );
}

export function chordIntervalLabels(chordKey: string): IntervalLabels {
  const overrides = CHORD_TONES[chordKey] ?? {};
  const intervals = CHORD_DEFINITIONS[chordKey]?.intervals ?? [];
  return new Map(intervals.map((i) => i % 12).map((s) => [s, overrides[s] ?? getIntervalName(s)]));
}

/** Major keys written with flats; F#/Gb is written with sharps. */
const FLAT_MAJOR_KEYS = new Set([1, 3, 5, 8, 10]);

/** How far each scale's tonic sits above its parent major key. */
const PARENT_OFFSET: Record<string, number> = {
  dorian: 2,
  phrygian: 4,
  lydian: 5,
  mixolydian: 7,
  natural_minor: 9,
  pentatonic_minor: 9,
  blues: 9,
  harmonic_minor: 9,
  melodic_minor: 9,
};
const MINOR_CHORDS = new Set(['minor', 'minor7', 'diminished', 'dim7']);

/** Whether a scale (or a chord, by its quality) on `root` is written with flats. */
export function prefersFlats(root: NoteName, kind: 'scale' | 'chord', key: string): boolean {
  const offset =
    kind === 'scale'
      ? (PARENT_OFFSET[key] ?? 0)
      : MINOR_CHORDS.has(key)
        ? PARENT_OFFSET.natural_minor
        : 0;
  return FLAT_MAJOR_KEYS.has((getNoteIndex(root) - offset + 12) % 12);
}

/**
 * The name of the note `semitones` above `rootName` (e.g. "Db", "F#") at the
 * degree `label` names. Falls back to the plain name when the degree would
 * need more than two accidentals.
 */
export function spellNote(rootName: string, semitones: number, label: string): string {
  const degree = label === 'R' ? 1 : Number(label.replace(/\D/g, '')) || 1;
  const rootLetter = LETTERS.indexOf(rootName[0] as (typeof LETTERS)[number]);
  const rootPitch = getNoteIndex(normalize(rootName));
  const letter = (rootLetter + degree - 1) % 7;
  const target = (rootPitch + semitones) % 12;
  const diff = ((target - LETTER_PITCH[letter] + 18) % 12) - 6;
  const accidental = ACCIDENTALS[diff];
  return accidental === undefined ? noteFromIndex(target) : `${LETTERS[letter]}${accidental}`;
}

const FLAT_TO_SHARP: Record<string, NoteName> = {
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
  Bb: 'A#',
};

function normalize(name: string): NoteName {
  return FLAT_TO_SHARP[name] ?? (name as NoteName);
}
