import { formatNote, type NoteName } from './notes';
import { getScaleNotes, SCALE_DEFINITIONS } from './scales';
import { chordIntervalLabels, prefersFlats, scaleIntervalLabels, spellNote } from './spelling';

/** The scale as written: root spelled by key preference, then every degree. */
function spellScale(root: NoteName, scaleKey: string): string[] {
  const rootName = formatNote(root, prefersFlats(root, 'scale', scaleKey));
  const labels = scaleIntervalLabels(scaleKey);
  return SCALE_DEFINITIONS[scaleKey].intervals.map((s) => spellNote(rootName, s, labels.get(s)!));
}

describe('interval labels', () => {
  it('names seven-note scales by degree', () => {
    expect([...scaleIntervalLabels('lydian').values()]).toEqual([
      'R',
      '2',
      '3',
      '#4',
      '5',
      '6',
      '7',
    ]);
    expect([...scaleIntervalLabels('harmonic_minor').values()]).toEqual([
      'R',
      '2',
      'b3',
      '4',
      '5',
      'b6',
      '7',
    ]);
    expect([...scaleIntervalLabels('phrygian').values()]).toEqual([
      'R',
      'b2',
      'b3',
      '4',
      '5',
      'b6',
      'b7',
    ]);
  });

  it('keeps the usual names for pentatonics and the blues scale', () => {
    expect([...scaleIntervalLabels('blues').values()]).toEqual(['R', 'b3', '4', 'b5', '5', 'b7']);
    expect([...scaleIntervalLabels('pentatonic_major').values()]).toEqual([
      'R',
      '2',
      '3',
      '5',
      '6',
    ]);
  });

  it('names chord tones by their function', () => {
    expect(chordIntervalLabels('augmented').get(8)).toBe('#5');
    expect(chordIntervalLabels('dim7').get(9)).toBe('bb7');
    expect(chordIntervalLabels('add9').get(2)).toBe('9');
    expect([...chordIntervalLabels('dominant7').values()]).toEqual(['R', '3', '5', 'b7']);
  });
});

describe('prefersFlats', () => {
  it.each([
    ['F', 'major', true],
    ['A#', 'major', true],
    ['C#', 'major', true],
    ['F#', 'major', false],
    ['A', 'major', false],
    ['D', 'natural_minor', true],
    ['G', 'natural_minor', true],
    ['E', 'natural_minor', false],
    ['G', 'dorian', true],
    ['C', 'lydian', false],
  ] as const)('%s %s → flats %s', (root, scale, expected) => {
    expect(prefersFlats(root, 'scale', scale)).toBe(expected);
  });

  it('reads a chord by its quality', () => {
    expect(prefersFlats('D', 'chord', 'minor')).toBe(true);
    expect(prefersFlats('D', 'chord', 'major')).toBe(false);
  });
});

describe('spelled scales', () => {
  it('writes each key the way notation does', () => {
    expect(spellScale('F', 'major')).toEqual(['F', 'G', 'A', 'Bb', 'C', 'D', 'E']);
    expect(spellScale('D', 'natural_minor')).toEqual(['D', 'E', 'F', 'G', 'A', 'Bb', 'C']);
    expect(spellScale('A', 'major')).toEqual(['A', 'B', 'C#', 'D', 'E', 'F#', 'G#']);
    expect(spellScale('C#', 'major')).toEqual(['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C']);
    expect(spellScale('F#', 'major')).toEqual(['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#']);
    expect(spellScale('F', 'lydian')).toEqual(['F', 'G', 'A', 'B', 'C', 'D', 'E']);
    expect(spellScale('A', 'harmonic_minor')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G#']);
  });

  it('spells the blue note as a flat fifth', () => {
    expect(spellScale('A', 'blues')).toEqual(['A', 'C', 'D', 'Eb', 'E', 'G']);
  });

  it('agrees with the pitch classes of every scale in every key', () => {
    const roots: NoteName[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    for (const scale of Object.keys(SCALE_DEFINITIONS)) {
      for (const root of roots) {
        const spelled = spellScale(root, scale);
        const pitches = getScaleNotes(root, scale);
        spelled.forEach((name, i) =>
          expect(enharmonicPitch(name)).toBe(enharmonicPitch(pitches[i]))
        );
      }
    }
  });
});

const LETTER_PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function enharmonicPitch(name: string): number {
  const shift = [...name.slice(1)].reduce((n, c) => n + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0);
  return (LETTER_PITCH[name[0]] + shift + 12) % 12;
}
