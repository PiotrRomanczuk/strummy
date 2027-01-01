/**
 * The chords of a key, derived here from the scale itself: stack every other
 * scale tone and read the triad's quality. The hand-written quality table must
 * say the same for all eight harmonised scales.
 */

import { getChordNotes } from './chords';
import { DIATONIC_QUALITIES, getDiatonicChords, type DiatonicQuality } from './diatonic';
import { CHROMATIC_NOTES } from './notes';
import { SCALE_DEFINITIONS, getScaleNotes } from './scales';

const QUALITY_BY_STACK: Record<string, DiatonicQuality> = {
  '4 3': '',
  '3 4': 'm',
  '3 3': '°',
  '4 4': '+',
};

const CHORD_BY_QUALITY: Record<DiatonicQuality, string> = {
  '': 'major',
  m: 'minor',
  '°': 'diminished',
  '+': 'augmented',
};

/** Quality of the triad on each scale degree, from the scale's own semitones. */
function stackedQualities(intervals: number[]): DiatonicQuality[] {
  const pitch = (degree: number) => intervals[degree % 7] + 12 * Math.floor(degree / 7);
  return intervals.map((_, degree) => {
    const third = pitch(degree + 2) - pitch(degree);
    const fifth = pitch(degree + 4) - pitch(degree + 2);
    return QUALITY_BY_STACK[`${third} ${fifth}`];
  });
}

const HARMONISED = Object.keys(DIATONIC_QUALITIES);

describe('diatonic chords', () => {
  it('harmonises exactly the seven-note scales', () => {
    const sevenNotes = Object.keys(SCALE_DEFINITIONS).filter(
      (key) => SCALE_DEFINITIONS[key].intervals.length === 7
    );
    expect(HARMONISED.sort()).toEqual(sevenNotes.sort());
  });

  it.each(HARMONISED)('%s: every quality is the one its stacked thirds give', (key) => {
    expect(DIATONIC_QUALITIES[key]).toEqual(stackedQualities(SCALE_DEFINITIONS[key].intervals));
  });

  it.each(HARMONISED)('%s: every chord stays inside the scale, in all twelve keys', (key) => {
    for (const root of CHROMATIC_NOTES) {
      const scale = getScaleNotes(root, key);
      const chords = getDiatonicChords(root, key);
      expect(chords.map((chord) => chord.root)).toEqual(scale);
      for (const chord of chords) {
        for (const tone of getChordNotes(chord.root, CHORD_BY_QUALITY[chord.quality])) {
          expect(scale).toContain(tone);
        }
      }
      // The numeral is the React key and test id of a chord button: one per degree.
      expect(new Set(chords.map((chord) => chord.roman)).size).toBe(7);
    }
  });
});
