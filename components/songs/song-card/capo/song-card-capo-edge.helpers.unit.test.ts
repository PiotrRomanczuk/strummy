import { studentCapoNote } from './song-card-capo.helpers';

const capo = (fret: number, shapes: Record<string, string> = { C: 'G' }) => ({ fret, shapes });

describe('studentCapoNote edge cases', () => {
  it.each([
    ['capo 0', capo(0)],
    ['capo -1', capo(-1)],
    ['capo -12', capo(-12)],
    ['no capo', null],
  ])('with %s and no song capo there is nothing to say', (_name, c) => {
    expect(studentCapoNote(c, null)).toBeNull();
    expect(studentCapoNote(c, undefined)).toBeNull();
  });

  it.each([
    ['capo 1', 1],
    ['capo 11', 11],
    ['capo 12', 12],
    ['capo 13, past the octave', 13],
  ])('takes %s from the analysis as it is', (_name, fret) => {
    expect(studentCapoNote(capo(fret), null)).toMatchObject({
      kind: 'analysis',
      fret,
      songFret: null,
    });
  });

  it.each([
    ['0', 0],
    ['-1', -1],
    ['NaN', Number.NaN],
    ['null', null],
    ['undefined', undefined],
  ])('does not count a song capo of %s as set', (_name, songFret) => {
    expect(studentCapoNote(capo(5), songFret)).toMatchObject({ kind: 'analysis', songFret: null });
    expect(studentCapoNote(null, songFret)).toBeNull();
  });

  it('names the song capo only when it differs, also by one fret and across the octave', () => {
    expect(studentCapoNote(capo(5), 5)).toMatchObject({ songFret: null });
    expect(studentCapoNote(capo(5), 6)).toMatchObject({ songFret: 6 });
    expect(studentCapoNote(capo(1), 12)).toMatchObject({ songFret: 12 });
    expect(studentCapoNote(capo(12), 1)).toMatchObject({ songFret: 1 });
  });

  it('falls back to the song capo when the analysis capo is 0 or negative', () => {
    expect(studentCapoNote(capo(0), 3)).toEqual({ kind: 'songOnly', songFret: 3 });
    expect(studentCapoNote(capo(-2), 3)).toEqual({ kind: 'songOnly', songFret: 3 });
  });

  it('keeps the chords and shapes in the same order, pairwise', () => {
    const note = studentCapoNote(capo(3, { Am: 'Gm', 'F#': 'E', 'Bb/D': 'G/B' }), null);
    expect(note).toMatchObject({ chords: ['Am', 'F#', 'Bb/D'], shapes: ['Gm', 'E', 'G/B'] });
  });

  it('gives empty lists for a capo without shapes', () => {
    expect(studentCapoNote(capo(2, {}), null)).toMatchObject({
      kind: 'analysis',
      chords: [],
      shapes: [],
    });
  });

  it('keeps Polish letters and very long names untouched', () => {
    const long = 'C'.repeat(10_000);
    expect(studentCapoNote(capo(2, { Żółć: long }), null)).toMatchObject({
      chords: ['Żółć'],
      shapes: [long],
    });
  });

  it('does not mutate the capo it was given', () => {
    const c = Object.freeze({ fret: 2, shapes: Object.freeze({ C: 'A' }) });
    expect(studentCapoNote(c, 4)).toMatchObject({ songFret: 4 });
  });
});
