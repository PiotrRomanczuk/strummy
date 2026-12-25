import { parseChord } from './chord-parser';
import {
  chordToRomanNumeral,
  chordsToRomanNumerals,
  degreeNumeral,
  tonicNumeral,
} from './roman-numeral';

const numeral = (chord: string, key: string) => {
  const parsed = parseChord(chord);
  if (!parsed) throw new Error(`not a chord: ${chord}`);
  return chordToRomanNumeral(parsed, key);
};

describe('degreeNumeral edge cases', () => {
  it.each([
    [0, 'I'],
    [1, 'bII'],
    [2, 'II'],
    [3, 'bIII'],
    [4, 'III'],
    [5, 'IV'],
    [6, 'bV'],
    [7, 'V'],
    [8, 'bVI'],
    [9, 'VI'],
    [10, 'bVII'],
    [11, 'VII'],
  ])('major key, %i semitones above the tonic is %s', (semitones, expected) => {
    expect(degreeNumeral(semitones, false, false).numeral).toBe(expected);
  });

  it.each([
    [0, 'I', true],
    [1, 'bII', false],
    [2, 'II', true],
    [3, 'III', true],
    [4, '#III', false],
    [5, 'IV', true],
    [6, '#IV', false],
    [7, 'V', true],
    [8, 'VI', true],
    [9, '#VI', false],
    [10, 'VII', true],
    [11, '#VII', false],
  ])(
    'minor key, %i semitones above the tonic is %s (in scale: %s)',
    (semitones, expected, isInScale) => {
      const result = degreeNumeral(semitones, true, false);
      expect(result.numeral).toBe(expected);
      expect(result.isInScale).toBe(isInScale);
    }
  );

  it.each([
    [-1, 11],
    [-12, 0],
    [-13, 11],
    [12, 0],
    [13, 1],
    [24, 0],
    [1_000_003, 1_000_003 % 12],
  ])('wraps %i semitones like %i', (semitones, wrapped) => {
    expect(degreeNumeral(semitones, false, false)).toEqual(degreeNumeral(wrapped, false, false));
    expect(degreeNumeral(semitones, true, true)).toEqual(degreeNumeral(wrapped, true, true));
  });

  it('writes lower case numerals for lower case chords, accidental first', () => {
    expect(degreeNumeral(10, false, true).numeral).toBe('bvii');
    expect(degreeNumeral(9, true, true).numeral).toBe('#vi');
  });
});

describe('chordToRomanNumeral edge cases', () => {
  it.each(['', 'm', 'H', 'Hm', 'x', 'C##', 'c', ' C'])(
    'returns the raw chord and degree -1 for key %p that is not a key',
    (key) => {
      const result = numeral('G', key);
      expect(result).toEqual({ numeral: 'G', degree: -1, isDiatonic: false });
    }
  );

  it.each([
    ['Gb', 'F#'],
    ['F#', 'Gb'],
    ['B', 'Cb'],
    ['E#', 'F'],
    ['C#', 'Db'],
  ])('reads %s in the key of %s as its tonic', (chord, key) => {
    expect(numeral(chord, key)).toMatchObject({ numeral: 'I', degree: 1, isDiatonic: true });
  });

  it.each([
    ['Bb', 'C', 'bVII'],
    ['Ab', 'C', 'bVI'],
    ['Eb', 'C', 'bIII'],
    ['Db', 'C', 'bII'],
    ['F#', 'C', 'bV'],
  ])('marks the borrowed chord %s in %s as %s, not diatonic', (chord, key, expected) => {
    expect(numeral(chord, key)).toMatchObject({ numeral: expected, isDiatonic: false });
  });

  it.each([
    ['Am', 'Am', 'i', true],
    ['C', 'Am', 'III', true],
    ['G', 'Am', 'VII', true],
    ['E', 'Am', 'V', false],
    ['Em', 'Am', 'v', true],
    ['A', 'Am', 'I', false],
    ['Bb', 'Am', 'bII', false],
  ])('chord %s in the minor key %s is %s (diatonic: %s)', (chord, key, expected, isDiatonic) => {
    expect(numeral(chord, key)).toMatchObject({ numeral: expected, isDiatonic });
  });

  it('writes a diminished chord with the degree mark and keeps the extension', () => {
    expect(numeral('Bdim', 'C')).toMatchObject({ numeral: 'vii°', isDiatonic: true });
    expect(numeral('Bdim7', 'C').numeral).toBe('vii°7');
  });

  it.each([
    ['Cmaj7', 'Imaj7'],
    ['CM7', 'Imaj7'],
    ['C7', 'I7'],
    ['Amin7', 'vi7'],
    ['Amin', 'vi'],
    ['Gsus4', 'Vsus4'],
    ['G7sus4', 'V7sus4'],
    ['Caug', 'I+'],
    ['Cadd9', 'Iadd9'],
  ])('writes %s in C as %s', (chord, expected) => {
    expect(numeral(chord, 'C').numeral).toBe(expected);
  });

  it('keeps a half-diminished seventh in the key on the diminished degree only', () => {
    expect(numeral('Bm7b5', 'C')).toMatchObject({ numeral: 'vii7b5', isDiatonic: true });
    expect(numeral('Bm7b5', 'Am')).toMatchObject({ numeral: 'ii7b5', isDiatonic: true });
    // Dm7b5 has an A-flat: not a chord of C major.
    expect(numeral('Dm7b5', 'C').isDiatonic).toBe(false);
  });

  it('counts power and suspended chords as diatonic wherever the root is in the scale', () => {
    expect(numeral('E5', 'C')).toMatchObject({ numeral: 'III', isDiatonic: true });
    expect(numeral('G5', 'C').isDiatonic).toBe(true);
    expect(numeral('Dsus4', 'C').isDiatonic).toBe(true);
    expect(numeral('C#sus4', 'C').isDiatonic).toBe(false);
  });

  it('does not count an augmented chord as diatonic', () => {
    expect(numeral('Caug', 'C').isDiatonic).toBe(false);
  });

  it('ignores the slash bass: C/E is the same function as C', () => {
    expect(numeral('C/E', 'C')).toEqual(numeral('C', 'C'));
  });

  it('reads the same chord one octave of keys apart consistently for all 12 tonics', () => {
    const tonics = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    for (const tonic of tonics) {
      expect(numeral(tonic, tonic).numeral).toBe('I');
      expect(numeral(`${tonic}m`, `${tonic}m`).numeral).toBe('i');
    }
  });

  it('keeps the numeral of a chord outside the key stable when the key changes mid-song', () => {
    const chords = ['C', 'G', 'Am', 'F'].map((c) => parseChord(c)!);
    const inC = chordsToRomanNumerals(chords, 'C').map((r) => r.numeral);
    const inG = chordsToRomanNumerals(chords, 'G').map((r) => r.numeral);
    expect(inC).toEqual(['I', 'V', 'vi', 'IV']);
    expect(inG).toEqual(['IV', 'I', 'ii', 'bVII']);
  });
});

describe('chordsToRomanNumerals edge cases', () => {
  it('is empty for no chords', () => {
    expect(chordsToRomanNumerals([], 'C')).toEqual([]);
  });

  it('keeps order and duplicates, and does not mutate the input', () => {
    const chords = Object.freeze(['G', 'C', 'G'].map((c) => Object.freeze(parseChord(c)!)));
    expect(chordsToRomanNumerals([...chords], 'C').map((r) => r.numeral)).toEqual(['V', 'I', 'V']);
  });
});

describe('tonicNumeral edge cases', () => {
  it.each(['', 'N', '?', '%', '|', 'N.C.', '(G)', 'x', 'bbVII', '##IV', 'Żółć', '😀'])(
    'leaves the token %p that is not a numeral as it is',
    (token) => {
      expect(tonicNumeral(token, true)).toBe(token);
      expect(tonicNumeral(token, false)).toBe(token);
    }
  );

  it('does not change a major key numeral, but writes a sharp as the flat the app uses', () => {
    for (const n of ['I', 'bVII', 'IV', 'vi', 'bV', 'ii']) expect(tonicNumeral(n, false)).toBe(n);
    expect(tonicNumeral('#IV', false)).toBe('bV');
  });

  it.each([
    ['I', 'I'],
    ['bIII', 'III'],
    ['bVI', 'VI'],
    ['bVII', 'VII'],
    ['iv', 'iv'],
    ['v', 'v'],
    ['III', '#III'],
    ['VII', '#VII'],
  ])('converts %s against the major scale to %s in a minor key', (token, expected) => {
    expect(tonicNumeral(token, true)).toBe(expected);
  });

  it('keeps what follows the numeral: extension, degree mark, slash', () => {
    expect(tonicNumeral('bVII7', true)).toBe('VII7');
    expect(tonicNumeral('vii°', true)).toBe('#vii°');
    expect(tonicNumeral('V/V', true)).toBe('V/V');
  });

  it('keeps double and leading spaces between half-bar tokens', () => {
    expect(tonicNumeral('bVII  IV', true)).toBe('VII  IV');
    expect(tonicNumeral(' bVII', true)).toBe(' VII');
  });

  it('keeps a 10 000 character token without a numeral and does not hang', () => {
    const long = 'z'.repeat(10_000);
    expect(tonicNumeral(long, true)).toBe(long);
  });
});
