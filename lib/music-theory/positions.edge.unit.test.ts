/**
 * Every position the board can offer: twelve roots × every scale and chord ×
 * every CAGED shape on the 15-fret neck. A position that skips a scale tone or
 * leaves the neck teaches the wrong pattern, so none may.
 */

import {
  CAGED_ORDER,
  CAGED_SHAPES,
  findNoteOnString,
  getActiveCAGEDShapes,
  type CagedPosition,
} from './caged';
import { CHORD_DEFINITIONS, getChordNotes } from './chords';
import {
  CHROMATIC_NOTES,
  STANDARD_TUNING,
  TOTAL_FRETS,
  getNoteAtFret,
  noteFromIndex,
  type NoteName,
} from './notes';
import {
  POSITION_WIDTH,
  STANDARD_TUNING_MIDI,
  positionNotes,
  rootToRootRun,
  scaleWindow,
  type PositionNote,
} from './positions';
import { SCALE_DEFINITIONS, getScaleNotes } from './scales';

const everyPosition = CHROMATIC_NOTES.flatMap((root) =>
  getActiveCAGEDShapes(root).map((position) => ({ root, position }))
);

/** Up from the lowest root to the highest and back over the same notes. */
function expectRootToRoot(notes: PositionNote[], root: NoteName) {
  const run = rootToRootRun(notes, root);
  const top = (run.length - 1) / 2;
  const up = run.slice(0, top + 1);
  expect([run[0].note, run[top].note]).toEqual([root, root]);
  expect(run.slice(top)).toEqual([...up].reverse());
  expect(up.map((n) => n.midi)).toEqual([...up.map((n) => n.midi)].sort((a, b) => a - b));
  // Nothing of the root lies outside the walk.
  const roots = notes.filter((n) => n.note === root).map((n) => n.midi);
  expect([Math.min(...roots), Math.max(...roots)]).toEqual([run[0].midi, run[top].midi]);
}

describe('standard tuning', () => {
  it('has the same open strings as MIDI numbers and as names, low E first', () => {
    expect(STANDARD_TUNING_MIDI.map(noteFromIndex)).toEqual(STANDARD_TUNING);
    expect(STANDARD_TUNING_MIDI.slice(1).map((m, i) => m - STANDARD_TUNING_MIDI[i])).toEqual([
      5, 5, 5, 4, 5,
    ]);
  });
});

describe('findNoteOnString', () => {
  it('returns the first fret at or above the floor for every string, note and floor', () => {
    STANDARD_TUNING.forEach((open, string) => {
      const frets = Array.from({ length: TOTAL_FRETS + 1 }, (_, fret) => getNoteAtFret(open, fret));
      for (const note of CHROMATIC_NOTES) {
        for (let floor = 0; floor <= TOTAL_FRETS + 1; floor++) {
          expect(findNoteOnString(string, note, floor)).toBe(frets.indexOf(note, floor));
        }
      }
    });
  });

  it('finds nothing on a neck without the note', () => {
    expect(findNoteOnString(0, 'F', 0, 0)).toBe(-1);
    expect(findNoteOnString(0, 'E', 0, 0)).toBe(0);
    expect(findNoteOnString(-1, 'E')).toBe(-1);
  });
});

describe('CAGED shapes', () => {
  /** Where a shape's window would start and end, moved up an octave when it falls off the nut. */
  function windowOf(root: NoteName, shape: keyof typeof CAGED_SHAPES): [number, number] {
    const { anchorString, span } = CAGED_SHAPES[shape];
    const rootFret = findNoteOnString(anchorString, root);
    const octave = rootFret + span[0] < 0 ? 12 : 0;
    return [rootFret + octave + span[0], rootFret + octave + span[1]];
  }

  it('offers every shape that fits the neck, on every root, and no other', () => {
    for (const root of CHROMATIC_NOTES) {
      const fitting = CAGED_ORDER.filter((shape) => windowOf(root, shape)[1] <= TOTAL_FRETS);
      const offered = getActiveCAGEDShapes(root);
      expect(offered.map((p) => p.shape).sort()).toEqual([...fitting].sort());
      for (const { shape, startFret, endFret } of offered) {
        expect([startFret, endFret]).toEqual(windowOf(root, shape));
      }
    }
  });

  it('puts the root of every shape on its anchor string, inside its window', () => {
    for (const { root, position } of everyPosition) {
      const { anchorString } = CAGED_SHAPES[position.shape];
      expect(getNoteAtFret(STANDARD_TUNING[anchorString], position.rootFret)).toBe(root);
      expect(position.rootFret).toBeGreaterThanOrEqual(position.startFret);
      expect(position.rootFret).toBeLessThanOrEqual(position.endFret);
    }
  });

  it('has nothing to offer on a neck without frets', () => {
    for (const root of CHROMATIC_NOTES) expect(getActiveCAGEDShapes(root, 0)).toEqual([]);
  });
});

describe('scale positions', () => {
  it.each(Object.keys(SCALE_DEFINITIONS))(
    '%s: no position skips a tone or leaves the neck',
    (key) => {
      for (const { root, position } of everyPosition) {
        const scale = getScaleNotes(root, key);
        const { startFret, endFret } = scaleWindow(position);
        const notes = positionNotes(scale, { startFret, endFret });

        expect(endFret - startFret + 1).toBe(POSITION_WIDTH);
        expect(startFret).toBeGreaterThanOrEqual(0);
        expect(endFret).toBeLessThanOrEqual(TOTAL_FRETS);
        expect(notes.every((n) => n.fret >= startFret && n.fret <= endFret)).toBe(true);
        // Every pitch from the lowest to the highest note that belongs to the scale, once.
        const pitches = Array.from(
          { length: notes[notes.length - 1].midi - notes[0].midi + 1 },
          (_, i) => notes[0].midi + i
        );
        expect(notes.map((n) => n.midi)).toEqual(
          pitches.filter((midi) => scale.includes(noteFromIndex(midi)))
        );
        expect(new Set(notes.map((n) => n.string)).size).toBe(STANDARD_TUNING.length);
        expectRootToRoot(notes, root);
      }
    }
  );
});

describe('chord positions', () => {
  it.each(Object.keys(CHORD_DEFINITIONS))('%s: every shape holds the whole chord', (key) => {
    for (const { root, position } of everyPosition) {
      const chord = getChordNotes(root, key);
      const notes = positionNotes(chord, position);
      expect([...new Set(notes.map((n) => n.note))].sort()).toEqual([...chord].sort());
      expectRootToRoot(notes, root);
    }
  });
});

describe('at the edges', () => {
  const position = (startFret: number, endFret: number): CagedPosition => ({
    shape: 'E',
    startFret,
    endFret,
    rootFret: startFret,
  });

  it('keeps the window on a neck shorter than a position', () => {
    expect(scaleWindow(position(2, 5), 3)).toEqual({ startFret: 0, endFret: 3 });
    expect(scaleWindow(position(0, 3), 0)).toEqual({ startFret: 0, endFret: 0 });
  });

  it('plays the open strings alone in a one-fret window at the nut', () => {
    const open = positionNotes(CHROMATIC_NOTES, { startFret: 0, endFret: 0 });
    expect(open.map((n) => n.midi)).toEqual([...STANDARD_TUNING_MIDI]);
  });

  it('has no notes and no run without an overlay', () => {
    expect(positionNotes([], { startFret: 0, endFret: 4 })).toEqual([]);
    expect(rootToRootRun([], 'A')).toEqual([]);
  });

  it('walks a single note once, not back and forth', () => {
    const [low] = positionNotes(['E'], { startFret: 0, endFret: 0 });
    expect(rootToRootRun([low], 'E')).toEqual([low]);
  });
});
