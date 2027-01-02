/**
 * Every chord quality on all twelve roots, built here by stacking intervals and
 * compared with `CHORD_DEFINITIONS`: a wrong number there is a wrong chord on the
 * neck, in the chord map and in the quiz.
 */

import { CHORD_DEFINITIONS, getChordDisplayName, getChordNotes, isNoteInChord } from './chords';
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

  it('writes every chord with its own suffix, on every root', () => {
    for (const key of Object.keys(STACK)) {
      for (const root of CHROMATIC_NOTES) {
        expect(getChordDisplayName(root, key)).toBe(`${root}${SUFFIX[key]}`);
      }
    }
    expect(new Set(Object.values(SUFFIX)).size).toBe(Object.keys(STACK).length);
  });
});

describe('isNoteInChord', () => {
  it('says yes to A, C and E in A minor and to nothing else', () => {
    const inside = CHROMATIC_NOTES.filter((note) => isNoteInChord(note, 'A', 'minor'));
    expect(inside).toEqual(['C', 'E', 'A']);
  });

  it('says yes to exactly the chord tones of every chord on every root', () => {
    for (const key of Object.keys(STACK)) {
      for (const root of CHROMATIC_NOTES) {
        sameNotes(
          CHROMATIC_NOTES.filter((note) => isNoteInChord(note, root, key)),
          getChordNotes(root, key)
        );
      }
    }
  });
});

describe('a chord the app does not know', () => {
  it('has no notes and is written as its root alone', () => {
    expect(getChordNotes('C', 'nonexistent')).toEqual([]);
    expect(isNoteInChord('C', 'C', 'nonexistent')).toBe(false);
    expect(getChordDisplayName('C', 'nonexistent')).toBe('C');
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
