import { CHROMATIC_NOTES, formatNote, getIntervalName, getSemitoneDistance } from './notes';

describe('formatNote', () => {
  it('writes sharps unless flats are asked for', () => {
    expect(CHROMATIC_NOTES.map((note) => formatNote(note))).toEqual([...CHROMATIC_NOTES]);
  });

  it('writes the five sharps as flats when asked and leaves the natural notes alone', () => {
    expect(CHROMATIC_NOTES.map((note) => formatNote(note, true))).toEqual(
      'C Db D Eb E F Gb G Ab A Bb B'.split(' ')
    );
  });
});

describe('getSemitoneDistance', () => {
  it.each([
    ['C', 'C', 0],
    ['C', 'E', 4],
    ['C', 'G', 7],
    ['E', 'F', 1],
    ['G', 'C', 5],
    ['A', 'C', 3],
  ] as const)('counts from %s up to %s as %i', (root, note, semitones) => {
    expect(getSemitoneDistance(root, note)).toBe(semitones);
  });
});

describe('getIntervalName', () => {
  it('names the twelve intervals above a root', () => {
    const names = Array.from({ length: 12 }, (_, semitones) => getIntervalName(semitones));
    expect(names).toEqual('R b2 2 b3 3 4 b5 5 b6 6 b7 7'.split(' '));
  });

  it.each([
    [19, '5'],
    [-1, '7'],
    [-5, '5'],
  ])('names %i semitones as %s, folded into the octave', (semitones, name) => {
    expect(getIntervalName(semitones)).toBe(name);
  });
});
