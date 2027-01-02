/**
 * Every scale in all twelve keys, checked against the step patterns printed in
 * method books rather than against `SCALE_DEFINITIONS` itself: one wrong number
 * in that table is a wrong note on every string.
 */

import { CHROMATIC_NOTES, getNoteIndex, noteFromIndex, type NoteName } from './notes';
import {
  SCALE_DEFINITIONS,
  getNoteDegree,
  getScaleNotes,
  getScaleStepFormula,
  isNoteInScale,
} from './scales';

const SEMITONES: Record<string, number> = { H: 1, W: 2, WH: 3 };

/** H = half step, W = whole step, WH = a step and a half. */
const STEPS: Record<string, string> = {
  major: 'W-W-H-W-W-W-H',
  natural_minor: 'W-H-W-W-H-W-W',
  pentatonic_major: 'W-W-WH-W-WH',
  pentatonic_minor: 'WH-W-W-WH-W',
  blues: 'WH-W-H-H-WH-W',
  dorian: 'W-H-W-W-W-H-W',
  mixolydian: 'W-W-H-W-W-H-W',
  phrygian: 'H-W-W-W-H-W-W',
  lydian: 'W-W-W-H-W-W-H',
  harmonic_minor: 'W-H-W-W-H-WH-H',
  melodic_minor: 'W-H-W-W-W-W-H',
  chromatic: 'H-H-H-H-H-H-H-H-H-H-H-H',
};

const transpose = (notes: readonly NoteName[], semitones: number) =>
  notes.map((note) => noteFromIndex(getNoteIndex(note) + semitones));

/** The scale walked step by step from its root; the last entry closes the octave. */
function walk(root: NoteName, steps: string): NoteName[] {
  let index = getNoteIndex(root);
  return [root, ...steps.split('-').map((step) => noteFromIndex((index += SEMITONES[step])))];
}

const sameNotes = (a: NoteName[], b: NoteName[]) => expect([...a].sort()).toEqual([...b].sort());

describe('scales against their step patterns', () => {
  it('has a reference pattern for every scale the app offers', () => {
    expect(Object.keys(SCALE_DEFINITIONS).sort()).toEqual(Object.keys(STEPS).sort());
  });

  it.each(Object.entries(STEPS))(
    '%s walks %s from every root and closes the octave',
    (key, steps) => {
      for (const root of CHROMATIC_NOTES) {
        const walked = walk(root, steps);
        expect(walked.pop()).toBe(root);
        expect(getScaleNotes(root, key)).toEqual(walked);
      }
      expect(getScaleStepFormula(key)).toBe(steps);
    }
  );
});

describe('scales against each other', () => {
  it.each([
    ['dorian', 2],
    ['phrygian', 4],
    ['lydian', 5],
    ['mixolydian', 7],
    ['natural_minor', 9],
  ])('%s holds the notes of the major scale %i semitones below its root', (mode, offset) => {
    for (const parent of CHROMATIC_NOTES) {
      const [root] = transpose([parent], offset);
      sameNotes(getScaleNotes(root, mode), getScaleNotes(parent, 'major'));
    }
  });

  it('gives a major pentatonic and its relative minor pentatonic the same notes', () => {
    for (const root of CHROMATIC_NOTES) {
      const [relative] = transpose([root], 9);
      sameNotes(
        getScaleNotes(relative, 'pentatonic_minor'),
        getScaleNotes(root, 'pentatonic_major')
      );
    }
  });

  it('builds blues as the minor pentatonic plus the flat fifth', () => {
    for (const root of CHROMATIC_NOTES) {
      const [blueNote] = transpose([root], 6);
      const pentatonic = getScaleNotes(root, 'pentatonic_minor');
      expect(pentatonic).not.toContain(blueNote);
      sameNotes(getScaleNotes(root, 'blues'), [...pentatonic, blueNote]);
    }
  });
});

describe('transposing a scale', () => {
  it.each(Object.keys(STEPS))('%s moves as one block and comes back unchanged', (key) => {
    for (const root of CHROMATIC_NOTES) {
      const notes = getScaleNotes(root, key);
      for (const semitones of [1, 5, 11, 12, 13]) {
        const [newRoot] = transpose([root], semitones);
        const moved = getScaleNotes(newRoot, key);
        expect(moved).toEqual(transpose(notes, semitones));
        expect(transpose(moved, -semitones)).toEqual(notes);
      }
    }
  });
});

describe('getNoteDegree', () => {
  it('numbers the scale tones from 1 and gives 0 to every other note, in every key', () => {
    for (const key of Object.keys(STEPS)) {
      for (const root of CHROMATIC_NOTES) {
        const notes = getScaleNotes(root, key);
        expect(notes.map((note) => getNoteDegree(note, root, key))).toEqual(
          notes.map((_, i) => i + 1)
        );
        const outside = CHROMATIC_NOTES.filter((note) => !notes.includes(note));
        expect(outside.map((note) => getNoteDegree(note, root, key))).toEqual(outside.map(() => 0));
      }
    }
  });
});

describe('isNoteInScale', () => {
  it('says yes to the five notes of A minor pentatonic and to nothing else', () => {
    const inside = CHROMATIC_NOTES.filter((n) => isNoteInScale(n, 'A', 'pentatonic_minor'));
    expect(inside).toEqual(['C', 'D', 'E', 'G', 'A']);
  });

  it('says yes to exactly the scale tones of every scale on every root', () => {
    for (const key of Object.keys(STEPS)) {
      for (const root of CHROMATIC_NOTES) {
        sameNotes(
          CHROMATIC_NOTES.filter((note) => isNoteInScale(note, root, key)),
          getScaleNotes(root, key)
        );
      }
    }
  });
});

describe('a scale the app does not know', () => {
  it('has no notes, no degrees and no step formula', () => {
    expect(getScaleNotes('C', 'nonexistent')).toEqual([]);
    expect(isNoteInScale('C', 'C', 'nonexistent')).toBe(false);
    expect(getNoteDegree('C', 'C', 'nonexistent')).toBe(0);
    expect(getScaleStepFormula('nonexistent')).toBe('');
  });
});
