/**
 * The chord parser behind the harmony card and the chord statistics: what it
 * takes for the root, the quality and "the rest" decides which numeral is shown.
 */

import { parseChord, parseChordsColumn } from './chord-parser';

const read = (raw: string) => {
  const chord = parseChord(raw);
  return chord && [chord.root, chord.quality, chord.extension, chord.bass];
};

describe('parseChord', () => {
  it.each([
    ['C', ['C', 'major', '', null]],
    ['Bb', ['Bb', 'major', '', null]],
    ['F#m', ['F#', 'minor', '', null]],
    ['Amin', ['A', 'minor', '', null]],
    ['Amin7', ['A', 'minor', '7', null]],
    ['A-7', ['A', 'minor', '7', null]],
    ['Bm7b5', ['B', 'minor', '7b5', null]],
    ['Bdim7', ['B', 'diminished', '7', null]],
    ['B°', ['B', 'diminished', '', null]],
    ['Eaug', ['E', 'augmented', '', null]],
    ['E+7', ['E', 'augmented', '7', null]],
    ['Dsus4', ['D', 'suspended', '4', null]],
    ['A7sus4', ['A', 'major', '7sus4', null]],
    ['E5', ['E', 'power', '', null]],
    ['Cadd9', ['C', 'major', 'add9', null]],
  ])('reads %s', (raw, expected) => {
    expect(read(raw)).toEqual(expected);
  });

  it('keeps a major seventh apart from a dominant one, however it is written', () => {
    for (const raw of ['Cmaj7', 'CMaj7', 'CM7']) {
      expect(read(raw)).toEqual(['C', 'major', 'maj7', null]);
    }
    expect(read('C7')).toEqual(['C', 'major', '7', null]);
    expect(read('Cmmaj7')).toEqual(['C', 'minor', 'maj7', null]);
  });

  it('drops a "maj" or "M" that says no more than the letter does', () => {
    expect(read('Cmaj')).toEqual(['C', 'major', '', null]);
    expect(read('G#M')).toEqual(['G#', 'major', '', null]);
  });

  it.each([
    ['G/B', ['G', 'major', '', 'B']],
    ['Am7/G', ['A', 'minor', '7', 'G']],
    ['D/F#', ['D', 'major', '', 'F#']],
    ['D6/9', ['D', 'major', '6/9', null]],
  ])('splits the slash bass of %s, not the 9 of a 6/9', (raw, expected) => {
    expect(read(raw)).toEqual(expected);
  });

  it.each(['', '   ', 'H', 'x', 'c', '7', `C${'9'.repeat(50)}`])('is null for %p', (raw) => {
    expect(parseChord(raw)).toBeNull();
  });
});

describe('parseChordsColumn', () => {
  const names = (value: unknown) => parseChordsColumn(value).map((chord) => chord.raw);

  it.each([
    ['Em, G, D', ['Em', 'G', 'D']],
    ['Em G  D', ['Em', 'G', 'D']],
    ['Em,\nG,\r\nD', ['Em', 'G', 'D']],
    ['{Em,G,D}', ['Em', 'G', 'D']],
    ['{"F#m7","D/F#"}', ['F#m7', 'D/F#']],
    ['Em, , G,', ['Em', 'G']],
    ['{}', []],
  ])('splits %p', (value, expected) => {
    expect(names(value)).toEqual(expected);
  });

  it.each([null, undefined, '', 0, 7, ['Em'], { chords: 'Em' }])('is empty for %p', (value) => {
    expect(parseChordsColumn(value)).toEqual([]);
  });
});
