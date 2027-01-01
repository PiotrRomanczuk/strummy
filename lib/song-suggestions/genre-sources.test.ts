import {
  artistKey,
  catalogGenres,
  deezerIndex,
  looksPolish,
  polishArtists,
  proposeGenre,
  type GenreSong,
} from './genre-sources';
import { CONFIDENT } from './fields';

const song = (overrides: Partial<GenreSong> = {}): GenreSong => ({
  id: 's1',
  title: 'Arahja',
  author: 'Kult',
  category: null,
  lyrics: null,
  ...overrides,
});

const deezerFile = {
  Kult: ['Rock'],
  Oasis: ['Rock', 'Alternative'],
  Adele: ['Pop'],
  'Black Sabbath': ['Metal'],
  Eminem: ['Rap/Hip Hop'],
  Sanah: ['Pop'],
  Myslovitz: ['Pop'],
};
const deezer = deezerIndex(deezerFile);

/** The context a catalog of these songs gives. */
const ctx = (songs: GenreSong[] = []) => ({
  catalog: catalogGenres(songs),
  deezer,
  polish: polishArtists(songs),
});

describe('looksPolish', () => {
  it('is true for Polish letters in the title, artist or lyrics', () => {
    expect(looksPolish({ title: 'Sen o Warszawie', author: 'Czesław Niemen', lyrics: null })).toBe(
      true
    );
    expect(looksPolish({ title: 'Arahja', author: 'Kult', lyrics: 'Jest szkło, jest śnieg' })).toBe(
      true
    );
  });

  it('is false for lyrics without them and null when there is nothing to tell by', () => {
    expect(looksPolish({ title: 'Hello', author: 'Adele', lyrics: 'Hello, it is me' })).toBe(false);
    expect(looksPolish({ title: 'Arahja', author: 'Kult', lyrics: '  ' })).toBeNull();
  });

  it('does not take „ó” alone as Polish: Spanish has it too', () => {
    expect(
      looksPolish({ title: 'Corazón espinado', author: 'Santana', lyrics: 'Ay, corazón' })
    ).toBe(false);
    expect(
      looksPolish({ title: 'Canción del mariachi', author: 'Los Lobos', lyrics: null })
    ).toBeNull();
  });
});

describe('proposeGenre', () => {
  it('skips a song that already has a category', () => {
    expect(proposeGenre(song({ category: 'Rock' }), ctx())).toBeNull();
  });

  it('takes the category the artist’s other catalog songs share, before Deezer', () => {
    const catalog = ctx([
      song({ id: 'a', category: 'Polish Rock' }),
      song({ id: 'b', category: 'Polish Rock' }),
    ]);
    expect(proposeGenre(song(), catalog)).toMatchObject({
      value: 'Polish Rock',
      source: 'catalog:same-artist',
      confidence: 0.9,
    });
  });

  it('is unsure when the artist’s catalog songs disagree', () => {
    const catalog = ctx([
      song({ id: 'a', category: 'Rock' }),
      song({ id: 'b', category: 'Rock' }),
      song({ id: 'c', category: 'Blues' }),
    ]);
    const proposal = proposeGenre(song(), catalog);
    expect(proposal?.value).toBe('Rock');
    expect(proposal?.confidence).toBeLessThan(CONFIDENT);
  });

  it('reads a known alias in the catalog as its genre and ignores unknown spellings', () => {
    const metallica = (id: string, category: string) =>
      song({ id, title: 'One', author: 'Metallica', category });
    expect(
      proposeGenre(song({ author: 'Metallica' }), ctx([metallica('a', 'Metal Ballad')]))
    ).toMatchObject({
      value: 'Metal',
      source: 'catalog:same-artist',
    });
    expect(proposeGenre(song(), ctx([song({ id: 'a', category: 'Classical' })]))?.source).toBe(
      'deezer:artist-genres'
    );
  });

  it('takes the country from the artist’s other songs when this one tells nothing', () => {
    const polishSong = song({
      id: 'a',
      title: 'Chciałbym umrzeć',
      author: 'Myslovitz',
      category: '',
    });
    const proposal = proposeGenre(
      song({ title: 'Dla Ciebie', author: 'Myslovitz' }),
      ctx([polishSong])
    );
    expect(proposal).toMatchObject({ value: 'Polish Pop', confidence: 0.85 });
    const english = song({ id: 'b', title: 'Hello', author: 'Adele', lyrics: 'Hello, it is me' });
    expect(proposeGenre(song({ title: 'Skyfall', author: 'Adele' }), ctx([english]))).toMatchObject(
      {
        value: 'Pop',
        confidence: 0.85,
      }
    );
  });

  it('turns Rock into Polish Rock when the song is Polish', () => {
    const proposal = proposeGenre(song({ lyrics: 'Pokój, wszędzie pokój' }), ctx());
    expect(proposal).toMatchObject({ value: 'Polish Rock', confidence: 0.85 });
  });

  it('keeps Pop for a song with English lyrics, confidently', () => {
    const proposal = proposeGenre(
      song({ title: 'Hello', author: 'Adele', lyrics: 'Hello, it is me' }),
      ctx()
    );
    expect(proposal).toMatchObject({ value: 'Pop', confidence: 0.85 });
  });

  it('is unsure about Pop or Rock when nothing tells the country', () => {
    const proposal = proposeGenre(song(), ctx());
    expect(proposal?.value).toBe('Rock');
    expect(proposal?.confidence).toBeLessThan(CONFIDENT);
    expect(proposal?.reason).toContain('Polish Rock');
  });

  it('is unsure when Deezer lists several genres, and takes the first', () => {
    const proposal = proposeGenre(
      song({ title: 'Wonderwall', author: 'Oasis', lyrics: 'Today is gonna be' }),
      ctx()
    );
    expect(proposal?.value).toBe('Rock');
    expect(proposal?.confidence).toBeLessThan(CONFIDENT);
  });

  it('never groups songs of a placeholder author as one artist', () => {
    const catalog = ctx([song({ id: 'a', author: 'Unknown', category: 'Folk' })]);
    expect(proposeGenre(song({ author: 'Unknown' }), catalog)).toBeNull();
  });

  it('gives nothing for a Deezer genre without a canonical match or an unknown artist', () => {
    expect(proposeGenre(song({ author: 'Eminem' }), ctx())).toBeNull();
    expect(proposeGenre(song({ author: 'Nobody Known' }), ctx())).toBeNull();
    expect(proposeGenre(song({ author: null }), ctx())).toBeNull();
  });

  it('matches the lead artist of a collaboration and ignores case and spacing', () => {
    expect(artistKey('  Black   SABBATH ')).toBe('black sabbath');
    expect(artistKey('Unknown')).toBe('');
    const proposal = proposeGenre(
      song({ title: 'Iron Man', author: 'Black Sabbath feat. Someone', lyrics: 'I am iron man' }),
      ctx()
    );
    expect(proposal).toMatchObject({ value: 'Metal', confidence: 0.85 });
  });

  it('takes the country of the lead artist of a collaboration', () => {
    const catalog = [song({ id: 'k1', title: 'Gdy nie ma dzieci', lyrics: 'Ściany mają uszy' })];
    const proposal = proposeGenre(song({ id: 's2', author: 'Kult feat. Kazik' }), ctx(catalog));
    expect(proposal).toMatchObject({ value: 'Polish Rock', confidence: 0.85 });
  });
});
