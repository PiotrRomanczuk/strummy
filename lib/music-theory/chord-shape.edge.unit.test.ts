/**
 * Chord-shape edge cases around sharps, flats and Polish names (#1153, #1244): every root must fold onto exactly
 * one display name, whichever way a teacher spelled it, because the shape name is the shape's identity in the
 * chord map and in the chord diagram lookup.
 */

import { englishChordName } from './chord-names';
import { chordShape, chordShapes } from './chord-shape';

describe('chordShape: one name per pitch class', () => {
  it.each([
    // [spellings of the same major shape, display name]
    [['C#', 'Db'], 'C#'],
    [['D#', 'Eb'], 'Eb'],
    [['F#', 'Gb'], 'F#'],
    [['G#', 'Ab'], 'Ab'],
    [['A#', 'Bb'], 'Bb'],
  ])('folds major spellings %j into %s', (spellings, name) => {
    for (const spelling of spellings) expect(chordShape(spelling)).toBe(name);
  });

  it.each([
    [['C#m', 'Dbm'], 'C#m'],
    [['D#m', 'Ebm'], 'Ebm'],
    [['F#m', 'Gbm'], 'F#m'],
    [['G#m', 'Abm'], 'G#m'],
    [['A#m', 'Bbm'], 'Bbm'],
  ])('folds minor spellings %j into %s', (spellings, name) => {
    for (const spelling of spellings) expect(chordShape(spelling)).toBe(name);
  });

  it('keeps F# and F as different shapes, and F#m and Fm', () => {
    expect(chordShape('F#')).toBe('F#');
    expect(chordShape('F')).toBe('F');
    expect(chordShape('F#m')).toBe('F#m');
    expect(chordShape('Fm')).toBe('Fm');
  });

  it.each([
    ['F#7', 'F#'],
    ['F#maj7', 'F#'],
    ['F#sus4', 'F#'],
    ['F#m7', 'F#m'],
    ['F#m7b5', 'F#m'],
    ['F#/A#', 'F#'],
    ['F#m/C#', 'F#m'],
    ['Gb7', 'F#'],
    ['F#dim', 'F#dim'],
    ['Gbdim', 'F#dim'],
  ])('reads %s as the %s shape (F# with extensions and basses)', (token, expected) => {
    expect(chordShape(token)).toBe(expected);
  });
});

describe('Polish names with accidentals', () => {
  it.each([
    ['fis', 'F#m'],
    ['Fis', 'F#'],
    ['fis7', 'F#m7'],
    ['ges', 'Gbm'],
    ['Ges', 'Gb'],
    ['b', 'Bm'],
    ['B', 'B'],
    ['as', 'Abm'],
    ['As', 'Ab'],
    ['cis', 'C#m'],
    ['dis', 'D#m'],
    ['gis', 'G#m'],
  ])('rewrites %s to %s in English', (token, expected) => {
    expect(englishChordName(token)).toBe(expected);
  });

  it.each([
    ['fis', 'F#m'],
    ['Fis', 'F#'],
    ['ges', 'F#m'],
    ['Ges', 'F#'],
    ['as', 'G#m'],
    ['As', 'Ab'],
    ['h', 'Bm'],
    ['H', 'B'],
    ['H7', 'B'],
    ['cis', 'C#m'],
  ])('reads the Polish token %s as the %s shape', (token, expected) => {
    expect(chordShape(token)).toBe(expected);
  });

  it('keeps the plain English B / Bb distinct from Polish H', () => {
    expect(chordShape('B')).toBe('B');
    expect(chordShape('Bb')).toBe('Bb');
    expect(chordShape('H')).toBe('B');
  });
});

describe('every root under its Polish name', () => {
  it.each([
    ['c', 'C', 'Cm', 'C'],
    ['cis', 'Cis', 'C#m', 'C#'],
    ['d', 'D', 'Dm', 'D'],
    ['es', 'Es', 'Ebm', 'Eb'],
    ['e', 'E', 'Em', 'E'],
    ['f', 'F', 'Fm', 'F'],
    ['fis', 'Fis', 'F#m', 'F#'],
    ['g', 'G', 'Gm', 'G'],
    ['gis', 'Gis', 'G#m', 'Ab'],
    ['a', 'A', 'Am', 'A'],
    ['h', 'H', 'Bm', 'B'],
  ])('%s and %s are %s and %s, with a seventh too', (lower, upper, minor, major) => {
    for (const suffix of ['', '7']) {
      expect(chordShape(`${lower}${suffix}`)).toBe(minor);
      expect(chordShape(`${upper}${suffix}`)).toBe(major);
      // "Hm", "Fism": the upper-case name with the minor sign.
      expect(chordShape(`${upper}m${suffix}`)).toBe(minor);
    }
    expect(chordShape(`${upper}sus4`)).toBe(major);
  });

  it.each([
    ['c#', 'C#m'],
    ['f#', 'F#m'],
    ['g#7', 'G#m'],
  ])(
    'reads %s, a lower-case name with the sharp sign, as %s and not as the chord below it',
    (token, expected) => {
      expect(chordShape(token)).toBe(expected);
    }
  );

  it('does not guess at a lower-case name that already says minor', () => {
    // "c#m, a, e": here lower case is just lazy typing, and "a" would be A major.
    expect(chordShape('c#m')).toBeNull();
    expect(chordShape('am')).toBeNull();
  });

  it.each([
    ['G/H', 'G/B'],
    ['D/fis', 'D/F#'],
    ['e/H', 'Em/B'],
    ['C/Es', 'C/Eb'],
    ['F♯m/E', 'F#m/E'],
    ['D6/9', 'D6/9'],
  ])('writes the slash chord %s as %s', (token, expected) => {
    expect(englishChordName(token)).toBe(expected);
  });

  it('keeps a song on the chord map when its field uses Hm, G/H or the ♯ sign', () => {
    expect(chordShapes('Am, Hm7, G/H, F♯m')).toEqual(['Am', 'Bm', 'G', 'F#m']);
  });
});

describe('chordShapes: F# in real fields', () => {
  it('collapses the same shape written two ways into one entry', () => {
    expect(chordShapes('F#, Gb, F#7')).toEqual(['F#']);
    expect(chordShapes('F#m Gbm fis')).toEqual(['F#m']);
  });

  it('keeps F# and F#m apart', () => {
    expect(chordShapes('F# F#m')).toEqual(['F#', 'F#m']);
  });

  it('reads an F# progression with sharps and slash chords in first-seen order', () => {
    expect(chordShapes('F#m, D, A/C#, E, C#m')).toEqual(['F#m', 'D', 'A', 'E', 'C#m']);
  });

  it('is unreadable when one token is not a chord, even among F# chords', () => {
    expect(chordShapes('F#m D Chorus')).toBeNull();
    expect(chordShapes('F#m D x')).toBeNull();
  });

  it('counts distinct shapes, not tokens, against the limit of ten', () => {
    const repeated = Array.from({ length: 30 }, () => 'F#m D').join(' ');
    expect(chordShapes(repeated)).toEqual(['F#m', 'D']);
    expect(chordShapes('C C# D Eb E F F# G Ab A Bb')).toBeNull();
    expect(chordShapes('C C# D Eb E F F# G Ab A')).toHaveLength(10);
  });

  it('ignores repeat marks, bars and parenthesised notes', () => {
    expect(chordShapes('F#m | D | x2 (let ring) A')).toEqual(['F#m', 'D', 'A']);
  });
});
