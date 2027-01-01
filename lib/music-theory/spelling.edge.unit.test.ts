/**
 * Spelling in every key: the letters a student reads must run through the
 * alphabet, the key signatures must be the ones in the circle of fifths, and a
 * hand-picked sharp or flat root must never fall back to a bare pitch name.
 */

import { CHORD_DEFINITIONS } from './chords';
import { CHROMATIC_NOTES, formatNote, getNoteIndex, type NoteName } from './notes';
import { SCALE_DEFINITIONS } from './scales';
import { chordIntervalLabels, prefersFlats, scaleIntervalLabels, spellNote } from './spelling';

const LETTERS = 'CDEFGAB';
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SEVEN_NOTE_SCALES = Object.keys(SCALE_DEFINITIONS).filter(
  (key) => SCALE_DEFINITIONS[key].intervals.length === 7
);

/** Pitch class of a written name, computed here and not by the module under test. */
function pitchOf(name: string): number {
  const shift = [...name.slice(1)].reduce((sum, sign) => sum + (sign === '#' ? 1 : -1), 0);
  return (NATURAL[name[0]] + shift + 12) % 12;
}

const letterAbove = (letter: string, steps: number) =>
  LETTERS[(LETTERS.indexOf(letter) + steps) % 7];

/** The scale as the board writes it; the key picks sharps or flats unless told. */
function writtenScale(
  root: NoteName,
  key: string,
  useFlats = prefersFlats(root, 'scale', key)
): string[] {
  const rootName = formatNote(root, useFlats);
  const labels = scaleIntervalLabels(key);
  return SCALE_DEFINITIONS[key].intervals.map((s) => spellNote(rootName, s, labels.get(s)!));
}

describe('key signatures', () => {
  const SHARPS = [...'FCGDAEB'];
  const FLATS = [...'BEADGCF'];

  /** The major keys round the circle of fifths: C, G, D … F#, Db, Ab … F. */
  const SHARP_KEYS: NoteName[] = ['C', 'G', 'D', 'A', 'E', 'B', 'F#'];
  const FLAT_KEYS: NoteName[] = ['F', 'A#', 'D#', 'G#', 'C#'];

  const signature = (names: string[], sign: '#' | 'b') =>
    names.filter((name) => name.endsWith(sign)).map((name) => name[0]);

  it.each(SHARP_KEYS.map((key, count) => [key, count] as const))(
    '%s major has the first %i sharps and no flat',
    (key, count) => {
      const names = writtenScale(key, 'major');
      expect(signature(names, '#').sort()).toEqual(SHARPS.slice(0, count).sort());
      expect(signature(names, 'b')).toEqual([]);
    }
  );

  it.each(FLAT_KEYS.map((key, i) => [formatNote(key, true), key, i + 1] as const))(
    '%s major has its flats and no sharp',
    (_name, key, count) => {
      const names = writtenScale(key, 'major');
      expect(signature(names, 'b').sort()).toEqual(FLATS.slice(0, count).sort());
      expect(signature(names, '#')).toEqual([]);
    }
  );

  it('gives a natural minor key the signature of its relative major', () => {
    for (const major of CHROMATIC_NOTES) {
      const minor = CHROMATIC_NOTES[(getNoteIndex(major) + 9) % 12];
      expect(writtenScale(minor, 'natural_minor').sort()).toEqual(
        writtenScale(major, 'major').sort()
      );
    }
  });
});

describe('seven-note scales', () => {
  it.each(SEVEN_NOTE_SCALES)('%s uses each letter once, in order, in all twelve keys', (key) => {
    for (const root of CHROMATIC_NOTES) {
      const names = writtenScale(root, key);
      expect(names.map((name) => name[0]).join('')).toBe(
        names.map((_, i) => letterAbove(names[0][0], i)).join('')
      );
    }
  });
});

describe('sharps or flats, picked by the key', () => {
  const signs = (names: string[]) => names.join('').replace(/[A-G]/g, '').length;

  it.each([
    'major',
    'dorian',
    'phrygian',
    'lydian',
    'mixolydian',
    'natural_minor',
    'pentatonic_major',
    'pentatonic_minor',
    'blues',
  ])('%s is never written the harder way', (key) => {
    for (const root of CHROMATIC_NOTES) {
      const [sharps, flats] = [false, true].map((side) => signs(writtenScale(root, key, side)));
      expect(signs(writtenScale(root, key))).toBe(Math.min(sharps, flats));
    }
  });
});

describe('a root picked by hand (♯/♭ switch)', () => {
  const overlays = [
    ...Object.keys(SCALE_DEFINITIONS).map((key) => [key, scaleIntervalLabels(key)] as const),
    ...Object.keys(CHORD_DEFINITIONS).map((key) => [key, chordIntervalLabels(key)] as const),
  ];

  it.each(overlays)(
    '%s keeps its letters and pitches on every sharp and flat root',
    (_, labels) => {
      for (const useFlats of [false, true]) {
        for (const root of CHROMATIC_NOTES) {
          const rootName = formatNote(root, useFlats);
          for (const [semitones, label] of labels) {
            const degree = label === 'R' ? 1 : Number(label.replace(/\D/g, ''));
            const name = spellNote(rootName, semitones, label);
            expect(name[0]).toBe(letterAbove(rootName[0], degree - 1));
            expect(name).toMatch(/^[A-G](?:#{0,2}|b{0,2})$/);
            expect(pitchOf(name)).toBe((getNoteIndex(root) + semitones) % 12);
          }
        }
      }
    }
  );
});

describe('chord tone labels', () => {
  it('names every tone by its place in the chord', () => {
    const labelsOf = (key: string) => [...chordIntervalLabels(key).values()].join(' ');
    expect(Object.fromEntries(Object.keys(CHORD_DEFINITIONS).map((k) => [k, labelsOf(k)]))).toEqual(
      {
        major: 'R 3 5',
        minor: 'R b3 5',
        dominant7: 'R 3 5 b7',
        major7: 'R 3 5 7',
        minor7: 'R b3 5 b7',
        sus2: 'R 2 5',
        sus4: 'R 4 5',
        diminished: 'R b3 b5',
        augmented: 'R 3 #5',
        power: 'R 5',
        dim7: 'R b3 b5 bb7',
        add9: 'R 3 5 9',
      }
    );
  });

  it.each([
    ['C', 'dim7', ['C', 'Eb', 'Gb', 'Bbb']],
    ['F#', 'augmented', ['F#', 'A#', 'C##']],
    ['D', 'minor', ['D', 'F', 'A']],
    ['G', 'minor7', ['G', 'Bb', 'D', 'F']],
    ['E', 'dominant7', ['E', 'G#', 'B', 'D']],
    ['A#', 'major', ['Bb', 'D', 'F']],
  ] as const)('writes %s %s as %j', (root, key, expected) => {
    const rootName = formatNote(root, prefersFlats(root, 'chord', key));
    const names = [...chordIntervalLabels(key)].map(([s, label]) => spellNote(rootName, s, label));
    expect(names).toEqual(expected);
  });

  it('has no labels for an overlay it does not know', () => {
    expect(chordIntervalLabels('nonexistent').size).toBe(0);
    expect(scaleIntervalLabels('nonexistent').size).toBe(0);
  });
});
