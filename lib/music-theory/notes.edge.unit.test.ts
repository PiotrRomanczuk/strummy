/**
 * Note arithmetic at its edges: other tunings, a neck of 24 frets or none, a
 * capo, enharmonic names. The two note tables of the library must also agree.
 */

import {
  CHROMATIC_NOTES as SEMITONE_ORDER,
  MAJOR_SCALE_INTERVALS,
  MINOR_SCALE_INTERVALS,
  NOTE_TO_SEMITONE,
  semitoneDistance,
} from './chromatic';
import {
  CHROMATIC_NOTES,
  ENHARMONIC_MAP,
  STANDARD_TUNING,
  buildFretboard,
  formatNote,
  getIntervalName,
  getNoteAtFret,
  getNoteIndex,
  getSemitoneDistance,
  noteFromIndex,
  type NoteName,
} from './notes';
import { SCALE_DEFINITIONS } from './scales';

/** Open strings from the thickest to the thinnest. */
const TUNINGS: Record<string, NoteName[]> = {
  'drop D': ['D', 'A', 'D', 'G', 'B', 'E'],
  'open G': ['D', 'G', 'D', 'G', 'B', 'D'],
  DADGAD: ['D', 'A', 'D', 'G', 'A', 'D'],
  'half a step down': ['D#', 'G#', 'C#', 'F#', 'A#', 'D#'],
  'seven strings': ['B', 'E', 'A', 'D', 'G', 'B', 'E'],
  'four-string bass': ['E', 'A', 'D', 'G'],
};

describe('getNoteAtFret', () => {
  it('climbs one semitone per fret and repeats at 12 and 24, from every open note', () => {
    for (const open of CHROMATIC_NOTES) {
      for (let fret = 0; fret <= 24; fret++) {
        expect(getNoteAtFret(open, fret)).toBe(noteFromIndex(getNoteIndex(open) + fret));
      }
      expect([getNoteAtFret(open, 0), getNoteAtFret(open, 12), getNoteAtFret(open, 24)]).toEqual([
        open,
        open,
        open,
      ]);
    }
  });
});

describe('buildFretboard', () => {
  it('draws standard tuning up to the 15th fret unless told otherwise', () => {
    const board = buildFretboard();
    expect(board.map((row) => row[0])).toEqual(['E', 'A', 'D', 'G', 'B', 'E']);
    expect(board.map((row) => row.length)).toEqual([16, 16, 16, 16, 16, 16]);
  });

  it.each(Object.entries(TUNINGS))('%s: one row per string, opening on its note', (_, tuning) => {
    const board = buildFretboard(tuning, 24);
    expect(board.map((row) => row[0])).toEqual(tuning);
    expect(board.every((row) => row.length === 25)).toBe(true);
  });

  it('drop D changes the lowest string only', () => {
    const [low, ...rest] = buildFretboard(TUNINGS['drop D']);
    const [standardLow, ...standardRest] = buildFretboard();
    expect(rest).toEqual(standardRest);
    // The same note sits two frets higher once the string is two semitones lower.
    expect(low.slice(2)).toEqual(standardLow.slice(0, -2));
  });

  it('a capo reads like the same neck from its fret on', () => {
    for (let capo = 1; capo <= 11; capo++) {
      const raised = STANDARD_TUNING.map((open) => getNoteAtFret(open, capo));
      expect(buildFretboard(raised, 12)).toEqual(
        buildFretboard(STANDARD_TUNING, 12 + capo).map((row) => row.slice(capo))
      );
    }
  });

  it('is the open strings alone without frets, and empty without strings', () => {
    expect(buildFretboard(STANDARD_TUNING, 0)).toEqual(STANDARD_TUNING.map((open) => [open]));
    expect(buildFretboard([])).toEqual([]);
  });
});

describe('distances', () => {
  it('up and back down always close the octave', () => {
    for (const a of CHROMATIC_NOTES) {
      for (const b of CHROMATIC_NOTES) {
        const up = getSemitoneDistance(a, b);
        expect(noteFromIndex(getNoteIndex(a) + up)).toBe(b);
        expect((up + getSemitoneDistance(b, a)) % 12).toBe(0);
        expect(semitoneDistance(a, b)).toBe(up);
      }
    }
  });

  it('names an interval the same an octave higher or lower', () => {
    for (let semitones = 0; semitones < 12; semitones++) {
      expect(getIntervalName(semitones + 12)).toBe(getIntervalName(semitones));
      expect(getIntervalName(semitones - 24)).toBe(getIntervalName(semitones));
    }
  });

  it('has no distance to a name it does not know', () => {
    expect(semitoneDistance('H', 'C')).toBe(-1);
    expect(semitoneDistance('C', '')).toBe(-1);
  });
});

describe('the two note tables', () => {
  it('list the twelve notes in the same order', () => {
    expect([...SEMITONE_ORDER]).toEqual([...CHROMATIC_NOTES]);
    CHROMATIC_NOTES.forEach((note, i) => expect(NOTE_TO_SEMITONE[note]).toBe(i));
  });

  it('give a sharp and its flat name one pitch', () => {
    for (const [sharp, flat] of Object.entries(ENHARMONIC_MAP)) {
      expect(NOTE_TO_SEMITONE[flat]).toBe(NOTE_TO_SEMITONE[sharp]);
      expect(formatNote(sharp as NoteName, true)).toBe(flat);
    }
    const whiteKeys = { 'B#': 'C', 'E#': 'F', Cb: 'B', Fb: 'E' };
    for (const [name, natural] of Object.entries(whiteKeys)) {
      expect(NOTE_TO_SEMITONE[name]).toBe(NOTE_TO_SEMITONE[natural]);
    }
  });

  it('agree with the scale library on major and natural minor', () => {
    expect([...MAJOR_SCALE_INTERVALS]).toEqual(SCALE_DEFINITIONS.major.intervals);
    expect([...MINOR_SCALE_INTERVALS]).toEqual(SCALE_DEFINITIONS.natural_minor.intervals);
  });
});
