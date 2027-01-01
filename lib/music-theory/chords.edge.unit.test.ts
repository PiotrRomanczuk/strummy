/**
 * Every chord quality on all twelve roots, built here by stacking intervals and
 * compared with `CHORD_DEFINITIONS`: a wrong number there is a wrong chord on the
 * neck, in the chord map and in the quiz.
 */

import { CHORD_DEFINITIONS, getChordDisplayName, getChordNotes } from './chords';
import { CHROMATIC_NOTES, getNoteIndex, noteFromIndex, type NoteName } from './notes';

/** Semitones from one chord tone to the next, root upwards (4 = major third, 3 = minor third). */
const STACK: Record<string, number[]> = {
  major: [4, 3],
  minor: [3, 4],
  diminished: [3, 3],
  augmented: [4, 4],
  dominant7: [4, 3, 3],
  major7: [4, 3, 4],
  minor7: [3, 4, 3],
  dim7: [3, 3, 3],
  sus2: [2, 5],
  sus4: [5, 2],
  power: [7],
  add9: [4, 3, 7],
};

/** How each quality is written after its root. */
const SUFFIX: Record<string, string> = {
  major: '',
  minor: 'm',
  diminished: 'dim',
  augmented: 'aug',
  dominant7: '7',
  major7: 'maj7',
  minor7: 'm7',
  dim7: 'dim7',
  sus2: 'sus2',
  sus4: 'sus4',
  power: '5',
  add9: 'add9',
};

const above = (note: NoteName, semitones: number) => noteFromIndex(getNoteIndex(note) + semitones);

const sameNotes = (a: NoteName[], b: NoteName[]) => expect([...a].sort()).toEqual([...b].sort());

describe('chords against their stacked intervals', () => {
  it('has a reference for every chord the app offers', () => {
    expect(Object.keys(CHORD_DEFINITIONS).sort()).toEqual(Object.keys(STACK).sort());
  });

  it.each(Object.entries(STACK))('%s stacks %j on every root', (key, stack) => {
    for (const root of CHROMATIC_NOTES) {
      let top: NoteName = root;
      expect(getChordNotes(root, key)).toEqual([
        root,
        ...stack.map((step) => (top = above(top, step))),
      ]);
    }
  });

  it('writes every chord with its own suffix', () => {
    for (const key of Object.keys(STACK)) {
      expect(getChordDisplayName('F#', key)).toBe(`F#${SUFFIX[key]}`);
    }
    expect(new Set(Object.values(SUFFIX)).size).toBe(Object.keys(STACK).length);
  });
});

describe('chords that share their notes', () => {
  it('sus2 is the sus4 a fifth higher', () => {
    for (const root of CHROMATIC_NOTES) {
      sameNotes(getChordNotes(root, 'sus2'), getChordNotes(above(root, 7), 'sus4'));
    }
  });

  it.each([
    ['dim7', 3],
    ['augmented', 4],
  ])('%s repeats every %i semitones', (key, step) => {
    for (const root of CHROMATIC_NOTES) {
      sameNotes(getChordNotes(root, key), getChordNotes(above(root, step), key));
    }
  });

  it('a minor seventh holds the major triad on its third', () => {
    for (const root of CHROMATIC_NOTES) {
      const seventh = getChordNotes(root, 'minor7');
      for (const tone of getChordNotes(above(root, 3), 'major')) expect(seventh).toContain(tone);
    }
  });
});
