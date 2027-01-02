/**
 * Every chord diagram the app can draw, read the way a guitarist reads it: does
 * it play the chord it is named for, from the right bass note, and can a hand
 * hold it. A slip in one digit of the table is a wrong diagram for a student.
 */

import { CHORD_DEFINITIONS, getChordNotes } from './chords';
import { voicingForChord } from './chord-voicing-lookup';
import { ALL_CHORD_NAMES, CHORD_VOICINGS, type ChordVoicing } from './chord-voicings';
import { NOTE_TO_SEMITONE } from './chromatic';
import { CHROMATIC_NOTES, getNoteIndex, noteFromIndex } from './notes';
import { STANDARD_TUNING_MIDI } from './positions';

const NAME = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/;
const PERFECT_FIFTH = 7;
/** Fret rows of the smaller of the two diagrams (components/songs/ChordGrid). */
const DIAGRAM_ROWS = 4;

interface Fretted {
  string: number;
  fret: number;
  finger: number | null;
}

/** The strings that sound, low E first. */
const sounding = ({ frets, fingers }: ChordVoicing): Fretted[] =>
  frets.flatMap((fret, string) =>
    fret === null ? [] : [{ string, fret, finger: fingers[string] }]
  );

const pressed = (voicing: ChordVoicing) => sounding(voicing).filter((s) => s.fret > 0);

const parts = (voicing: ChordVoicing) => {
  const match = voicing.name.match(NAME);
  if (!match) throw new Error(`unreadable chord name ${voicing.name}`);
  return { root: match[1], suffix: match[2], bass: match[3] ?? match[1] };
};

const rows = CHORD_VOICINGS.map((voicing) => [voicing.name, voicing] as const);

describe.each(rows)('%s', (_, voicing) => {
  it('has six strings, each muted without a finger or fretted from 0 to 15', () => {
    expect(voicing.frets).toHaveLength(6);
    expect(voicing.fingers).toHaveLength(6);
    voicing.frets.forEach((fret, string) => {
      if (fret === null) expect(voicing.fingers[string]).toBeNull();
      else expect(Number.isInteger(fret) && fret >= 0 && fret <= 15).toBe(true);
    });
  });

  it('is named for the chord it plays', () => {
    const { root, suffix } = parts(voicing);
    expect(noteFromIndex(NOTE_TO_SEMITONE[root])).toBe(voicing.root);
    expect(suffix).toBe(CHORD_DEFINITIONS[voicing.chordKey].suffix);
  });

  it('sounds every tone of the chord; only a perfect fifth may be left out', () => {
    const played = new Set(
      sounding(voicing).map((s) => (STANDARD_TUNING_MIDI[s.string] + s.fret) % 12)
    );
    const { intervals } = CHORD_DEFINITIONS[voicing.chordKey];
    const missing = intervals.filter(
      (interval) => !played.has((getNoteIndex(voicing.root) + interval) % 12)
    );
    expect(missing.filter((interval) => interval !== PERFECT_FIFTH)).toEqual([]);
    // And nothing that is not in it.
    const chord = getChordNotes(voicing.root, voicing.chordKey);
    expect([...played].filter((pitch) => !chord.includes(noteFromIndex(pitch)))).toEqual([]);
  });

  it('has the note it names as its bass on the lowest string', () => {
    const [lowest] = sounding(voicing);
    expect((STANDARD_TUNING_MIDI[lowest.string] + lowest.fret) % 12).toBe(
      NOTE_TO_SEMITONE[parts(voicing).bass]
    );
  });

  it('can be held: one fret per finger, fingers in order, four frets at most', () => {
    const notes = pressed(voicing);
    const frets = notes.map((s) => s.fret);
    expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(3);

    for (const { finger, fret } of notes) {
      expect([1, 2, 3, 4]).toContain(finger);
      for (const other of notes) {
        if (other.finger === finger) expect(other.fret).toBe(fret);
        // The ring finger never reaches behind the middle one.
        if (other.finger! > finger!) expect(other.fret).toBeGreaterThanOrEqual(fret);
      }
    }
    const open = sounding(voicing).filter((s) => s.fret === 0);
    expect(open.every((s) => s.finger === 0)).toBe(true);
  });

  it('strums in one sweep: muted strings only outside the ones that sound', () => {
    const strings = sounding(voicing).map((s) => s.string);
    expect(strings).toEqual(strings.map((_, i) => strings[0] + i));
  });

  it('fits the diagram it is drawn in', () => {
    const frets = pressed(voicing).map((s) => s.fret);
    const { baseFret } = voicing;
    expect(Math.min(...frets)).toBeGreaterThanOrEqual(baseFret);
    expect(Math.max(...frets)).toBeLessThan(baseFret + DIAGRAM_ROWS);
    // Away from the nut there is no open string to draw a ring for.
    if (baseFret > 1) expect(voicing.frets).not.toContain(0);
  });

  it('is what the app draws for its name', () => {
    expect(voicingForChord(voicing.name)).toBe(voicing);
  });
});

describe('barres', () => {
  const barred = CHORD_VOICINGS.filter((voicing) => voicing.barre);

  it.each(barred.map((v) => [v.name, v] as const))(
    '%s lies flat under the index finger',
    (_, v) => {
      const { fret, fromString, toString } = v.barre!;
      const under = v.frets.slice(fromString, toString + 1);
      // Every string under the barre sounds, at its fret or above.
      expect(under.every((f) => f !== null && f >= fret)).toBe(true);
      expect([v.frets[fromString], v.frets[toString]]).toEqual([fret, fret]);
      // The index finger presses that fret and nothing else.
      v.fingers.forEach((finger, string) => {
        const isBarred = string >= fromString && string <= toString && v.frets[string] === fret;
        expect(finger === 1).toBe(isBarred);
      });
    }
  );
});

describe('the library as a whole', () => {
  it.each(['major', 'minor', 'power'])('draws a %s chord on all twelve roots', (chordKey) => {
    const roots = CHORD_VOICINGS.filter((v) => v.chordKey === chordKey).map((v) => v.root);
    expect(CHROMATIC_NOTES.filter((note) => !roots.includes(note))).toEqual([]);
  });

  it('names each diagram once', () => {
    const names = CHORD_VOICINGS.map((v) => v.name);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it('gives each diagram an id of its own', () => {
    const ids = CHORD_VOICINGS.map((v) => v.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  // The song form and the chord quiz offer this list.
  it('lists every diagram name for the app to offer', () => {
    expect(ALL_CHORD_NAMES).toEqual(CHORD_VOICINGS.map((v) => v.name));
  });
});
