/**
 * How a hand-typed `songs.chords` field is read. The fields marked "real" are values teachers typed (2026-11), as in
 * chord-shape.unit.test.ts: a small letter there is a minor chord, never a capital that lost its shift.
 */

import { knownChords } from '@/lib/repertoire-stats/chord-agreement';

import { chordFieldNames, isChordName } from './chord-names';
import { parseChordsColumn } from './chord-parser';
import { chordShape, chordShapes } from './chord-shape';
import { SONG_CHORD_SYMBOLS } from './song-chord-symbols.fixture';

const REAL_FIELDS = [
  'Am, G',
  'Bm F# A',
  '{G,e,b,C}',
  'Em7 G Dsus4 A7sus4',
  'D, G, Em, A, F#, Bm, C, C/B, Am, D/A',
  'D G | D G/A | D A | F#m Bm | A G/D F#m e/A D',
  'Intro: G9 F#7 E7 D9',
  'Zwrotka: a d E x2 Refren: C G (x4 każdy)',
  'Am-G-F-E',
];

describe('chordFieldNames', () => {
  it.each([
    // Polish: a small letter is minor, H is B, "is" sharpens, "es" and "s" flatten.
    ['G,e,b,C', ['G', 'Em', 'Bm', 'C']],
    ['h H h7 H7 Hm Hsus4', ['Bm', 'B', 'Bm7', 'B7', 'Bm', 'Bsus4']],
    ['fis, Fis, f#, cis, Es, as', ['F#m', 'F#', 'F#m', 'C#m', 'Eb', 'Abm']],
    ['G/H D/fis C/es e/A', ['G/B', 'D/F#', 'C/Eb', 'Em/A']],
    // English, also typed without the shift key.
    ['C, G/B, F#m, C/Bb', ['C', 'G/B', 'F#m', 'C/Bb']],
    ['c#m, a, e', ['C#m', 'A', 'E']],
    ['g d/f# em7 c', ['G', 'D/F#', 'Em7', 'C']],
    ['dsus4 cadd9 eb', ['Dsus4', 'Cadd9', 'Eb']],
    // A word that only starts like "am" says nothing about the chords beside it.
    ['a e amen', ['Am', 'Em']],
    // Separators, array braces, empty items, repeats, labels and repeat marks.
    ['{G,"e",b,C}', ['G', 'Em', 'Bm', 'C']],
    [' Am ,, G;F , ', ['Am', 'G', 'F']],
    ['Am-G-F-E', ['Am', 'G', 'F', 'E']],
    ['G C G', ['G', 'C', 'G']],
    ['Zwrotka: a d E x2 Refren: C G (x4 każdy)', ['Am', 'Dm', 'E', 'C', 'G']],
    ['Chorus: C | G | N.C. bis 2x', ['C', 'G']],
  ])('reads %p', (field, expected) => {
    expect(chordFieldNames(field)).toEqual(expected);
  });

  it.each(['', '  ', '{}', ', ;', 'każdy', 'amen', 'e|--0--|', 'h|---2|'])(
    'finds no chord in %p',
    (field) => {
      expect(chordFieldNames(field)).toEqual([]);
    }
  );

  it('keeps a chord it has no shape for as it was written', () => {
    const rare = ['Cø7', 'C7(b9)', 'Bm7-5', 'Cma7', 'G7alt'];
    expect(chordFieldNames(rare.join(', '))).toEqual(rare);
  });

  it('leaves every English symbol in the library as it is', () => {
    const english = SONG_CHORD_SYMBOLS.filter((symbol) => /^[A-G]/.test(symbol));
    expect(english.length).toBeGreaterThan(100);
    expect(chordFieldNames(english.join(', '))).toEqual(english);
  });
});

describe('one reading on every screen', () => {
  it.each(REAL_FIELDS)('%p: the song page lists the chords the chord map counts', (field) => {
    const shapes = parseChordsColumn(field).map((chord) => chordShape(chord.raw));
    expect([...new Set(shapes)]).toEqual(chordShapes(field));
  });

  it('counts Polish names in the statistics', () => {
    const minors = knownChords('{G,e,h,C}').filter((chord) => chord.quality === 'minor');
    expect(minors.map((chord) => chord.root)).toEqual(['E', 'B']);
  });
});

describe('isChordName', () => {
  it.each(['C', 'F#m7b5', 'Bb', 'D6/9', 'G/B', 'Caug'])('%s is one', (name) => {
    expect(isChordName(name)).toBe(true);
  });

  it.each(['', 'H', 'e', 'Bridge', 'Capo', 'G/H', 'B|--0--|'])('%p is not', (name) => {
    expect(isChordName(name)).toBe(false);
  });
});
