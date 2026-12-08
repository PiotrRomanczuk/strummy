import { studentCapoNote } from './song-card-capo.helpers';

const CAPO = { fret: 7, shapes: { D: 'G', Em: 'Am', A: 'D' } };

describe('studentCapoNote', () => {
  it("gives the analysis' fret with the shapes for the card's chords", () => {
    expect(studentCapoNote(CAPO, null)).toEqual({
      kind: 'analysis',
      fret: 7,
      chords: ['D', 'Em', 'A'],
      shapes: ['G', 'Am', 'D'],
      songFret: null,
    });
  });

  it("names the song page's capo only when it is set and differs", () => {
    expect(studentCapoNote(CAPO, 7)).toMatchObject({ songFret: null });
    expect(studentCapoNote(CAPO, 0)).toMatchObject({ songFret: null });
    expect(studentCapoNote(CAPO, 2)).toMatchObject({ kind: 'analysis', songFret: 2 });
  });

  it('warns that the card has no capo when only the song page has one', () => {
    expect(studentCapoNote(null, 3)).toEqual({ kind: 'songOnly', songFret: 3 });
    expect(studentCapoNote({ fret: 0, shapes: {} }, 3)).toEqual({ kind: 'songOnly', songFret: 3 });
  });

  it('says nothing when neither has a capo', () => {
    expect(studentCapoNote(null, null)).toBeNull();
    expect(studentCapoNote(null, 0)).toBeNull();
  });
});
