import { CONFIDENT } from './fields';
import { leadArtistKey } from './genre-sources.artists';
import {
  artistKey,
  catalogGenres,
  deezerIndex,
  genreContext,
  looksPolish,
  polishArtists,
  proposeGenre,
  type GenreContext,
  type GenreSong,
} from './genre-sources';

const song = (over: Partial<GenreSong> = {}): GenreSong => ({
  id: 's',
  title: 'Title',
  author: 'Kult',
  category: null,
  lyrics: null,
  ...over,
});

const context = (file: Record<string, string[]>, songs: GenreSong[] = []): GenreContext =>
  genreContext(songs, file);

describe('artistKey edge cases', () => {
  it.each([
    [null, ''],
    ['', ''],
    ['   ', ''],
    ['UNKNOWN', ''],
    ['Nieznany', ''],
    ['nieznana', ''],
    ['Brak', ''],
    ['N/A', ''],
    ['None', ''],
    ['---', ''],
    ['  Various   Artists ', ''],
    ['Various Artist', ''],
    ['Unknown Mortal Orchestra', 'unknown mortal orchestra'],
    ['  KULT  ', 'kult'],
    ['Black    Sabbath', 'black sabbath'],
    ['Łona', 'łona'],
  ])('%p is %p', (author, expected) => {
    expect(artistKey(author)).toBe(expected);
  });

  it('copes with a 10 000 character name', () => {
    expect(artistKey('A'.repeat(10_000))).toHaveLength(10_000);
  });
});

describe('leadArtistKey edge cases', () => {
  it.each([
    [null, ''],
    ['', ''],
    ['Kult feat. Sanah', 'kult'],
    ['Kult FEAT Sanah', 'kult'],
    ['Kult ft. Sanah', 'kult'],
    ['Kult ft Sanah', 'kult'],
    ['Kult & Sanah', 'kult'],
    ['Kult x Sanah', 'kult'],
    ['Kult, Sanah', 'kult'],
    ['Kult,Sanah', 'kult'],
    ['AC/DC', 'ac/dc'],
    ['Black Sabbath', 'black sabbath'],
    ['Xavier Naidoo', 'xavier naidoo'],
    ['Max Planck', 'max planck'],
    ['Unknown, Kult', ''],
  ])('%p leads with %p', (author, expected) => {
    expect(leadArtistKey(author)).toBe(expected);
  });

  it('splits a duo name at the ampersand, as written', () => {
    expect(leadArtistKey('Simon & Garfunkel')).toBe('simon');
  });
});

describe('looksPolish edge cases', () => {
  it.each([
    [
      'an upper case Polish letter in the title',
      { title: 'Łódź', author: null, lyrics: null },
      true,
    ],
    ['a Polish letter in the author only', { title: 'Hello', author: 'Żurek', lyrics: null }, true],
    ['a Polish letter in the lyrics only', { title: 'Hello', author: 'Adele', lyrics: 'ąę' }, true],
    ['nothing at all', { title: '', author: null, lyrics: null }, null],
    ['blank lyrics', { title: 'Hello', author: 'Adele', lyrics: ' \n\t ' }, null],
    ['empty lyrics', { title: 'Hello', author: 'Adele', lyrics: '' }, null],
    ['English lyrics', { title: 'Hello', author: 'Adele', lyrics: 'it is me' }, false],
    ['only ó in the title', { title: 'Canción', author: null, lyrics: 'letra' }, false],
    ['German and French letters', { title: 'Über', author: 'Édith', lyrics: 'schön' }, false],
    ['an emoji', { title: '🎸', author: null, lyrics: null }, null],
  ])('%s', (_name, input, expected) => {
    expect(looksPolish(input)).toBe(expected);
  });
});

describe('polishArtists edge cases', () => {
  it('is empty for no songs', () => {
    expect(polishArtists([]).size).toBe(0);
  });

  it('leaves out placeholder and missing artists and songs that say nothing', () => {
    const map = polishArtists([
      song({ author: 'Unknown', lyrics: 'ą' }),
      song({ author: null, lyrics: 'ą' }),
      song({ author: 'Kult', lyrics: null, title: 'Arahja' }),
    ]);
    expect(map.size).toBe(0);
  });

  it.each([
    ['false first, then true', [false, true], true],
    ['true first, then false', [true, false], true],
    ['only false', [false, false], false],
  ])('one Polish song decides: %s', (_name, flags, expected) => {
    const songs = flags.map((isPolish, i) =>
      song({ id: String(i), title: 'Hello', lyrics: isPolish ? 'zażółć' : 'hello' })
    );
    expect(polishArtists(songs).get('kult')).toBe(expected);
  });

  it('merges spellings of one artist by case and spacing', () => {
    const map = polishArtists([
      song({ author: 'KULT', lyrics: 'hello', title: 'a' }),
      song({ author: ' kult ', lyrics: 'zażółć', title: 'b' }),
    ]);
    expect([...map.entries()]).toEqual([['kult', true]]);
  });
});

describe('catalogGenres edge cases', () => {
  it('is empty for no songs, and skips songs with no author or an unknown category', () => {
    expect(catalogGenres([]).size).toBe(0);
    expect(
      catalogGenres([
        song({ author: null, category: 'Rock' }),
        song({ category: 'Shoegaze' }),
        song({ category: null }),
      ]).size
    ).toBe(0);
  });

  it('counts aliases and case as the canonical genre', () => {
    const counts = catalogGenres([
      song({ category: 'pop rock' }),
      song({ category: 'POP' }),
      song({ category: ' Pop ' }),
    ]);
    expect(counts.get('kult')?.get('Pop')).toBe(3);
  });

  it('does not mutate the songs', () => {
    const songs = Object.freeze([Object.freeze(song({ category: 'Rock' }))]) as GenreSong[];
    expect(catalogGenres(songs).size).toBe(1);
  });
});

describe('deezerIndex edge cases', () => {
  it('is empty for an empty file', () => {
    expect(deezerIndex({}).size).toBe(0);
  });

  it('keys artists like artistKey, and the last of two spellings wins', () => {
    const index = deezerIndex({ Kult: ['Rock'], ' KULT ': ['Pop'] });
    expect([...index.entries()]).toEqual([['kult', ['Pop']]]);
  });

  it('puts placeholder artists under the empty key, where no song can reach them', () => {
    expect(proposeGenre(song({ author: 'Unknown' }), context({ Unknown: ['Rock'] }))).toBeNull();
  });
});

describe('proposeGenre edge cases', () => {
  it.each([
    ['null author', { author: null }],
    ['empty author', { author: '' }],
    ['a placeholder author', { author: 'Nieznany' }],
    ['an artist Deezer does not know', { author: 'Nobody At All' }],
  ])('gives nothing for %s', (_name, over) => {
    expect(proposeGenre(song(over), context({ Kult: ['Rock'] }))).toBeNull();
  });

  it.each([
    ['empty string', ''],
    ['spaces', '   '],
    ['a tab', '\t'],
  ])('proposes for a song whose category is %s', (_name, category) => {
    expect(proposeGenre(song({ category }), context({ Kult: ['Metal'] }))).toMatchObject({
      value: 'Metal',
    });
  });

  it('gives nothing when Deezer lists no genres or only genres without a canonical match', () => {
    expect(proposeGenre(song(), context({ Kult: [] }))).toBeNull();
    expect(proposeGenre(song(), context({ Kult: ['Rap/Hip Hop', 'R&B', ''] }))).toBeNull();
  });

  it('reads Deezer genres by case and padding, and skips a leading unknown genre', () => {
    expect(proposeGenre(song(), context({ Kult: ['  METAL '] }))).toMatchObject({ value: 'Metal' });
    expect(proposeGenre(song(), context({ Kult: ['Rap/Hip Hop', 'Blues'] }))).toMatchObject({
      value: 'Blues',
      confidence: 0.85,
    });
  });

  it('counts the same genre twice in Deezer as one, so it stays sure', () => {
    const out = proposeGenre(song({ lyrics: 'hello' }), context({ Kult: ['Rock', 'rock'] }));
    expect(out).toMatchObject({ value: 'Rock', confidence: 0.85 });
  });

  it('makes only Pop and Rock Polish, never Metal or Blues', () => {
    const polish = song({ title: 'Żółć', lyrics: 'zażółć' });
    expect(proposeGenre(polish, context({ Kult: ['Pop'] }))?.value).toBe('Polish Pop');
    expect(proposeGenre(polish, context({ Kult: ['Rock'] }))?.value).toBe('Polish Rock');
    expect(proposeGenre(polish, context({ Kult: ['Metal'] }))?.value).toBe('Metal');
    expect(proposeGenre(polish, context({ Kult: ['Blues'] }))?.value).toBe('Blues');
  });

  it('stays unsure and mentions the Polish option when nothing tells the country, but not for Metal', () => {
    const pop = proposeGenre(song(), context({ Kult: ['Pop'] }));
    expect(pop).toMatchObject({ value: 'Pop', confidence: 0.6 });
    expect(pop?.reason).toContain('Polish Pop');
    expect(proposeGenre(song(), context({ Kult: ['Metal'] }))).toMatchObject({ confidence: 0.85 });
  });

  it('keeps every confidence in (0, 1] and below CONFIDENT whenever it is a guess', () => {
    const files = [{ Kult: ['Pop'] }, { Kult: ['Rock', 'Pop'] }, { Kult: ['Metal'] }];
    for (const file of files) {
      for (const lyrics of [null, 'hello', 'zażółć']) {
        const out = proposeGenre(song({ lyrics }), context(file));
        expect(out).not.toBeNull();
        expect(out!.confidence).toBeGreaterThan(0);
        expect(out!.confidence).toBeLessThanOrEqual(1);
      }
    }
    expect(proposeGenre(song(), context({ Kult: ['Pop'] }))!.confidence).toBeLessThan(CONFIDENT);
  });

  it('breaks a tie in the catalog by the genre that came first and stays unsure', () => {
    const catalog = [song({ id: 'a', category: 'Blues' }), song({ id: 'b', category: 'Rock' })];
    const out = proposeGenre(song(), context({}, catalog));
    expect(out).toMatchObject({ value: 'Blues', confidence: 0.6, source: 'catalog:same-artist' });
  });

  it('lists every genre with its count in the reason of a catalog proposal', () => {
    const catalog = [
      song({ id: 'a', category: 'Rock' }),
      song({ id: 'b', category: 'Rock' }),
      song({ id: 'c', category: 'Blues' }),
    ];
    expect(proposeGenre(song(), context({}, catalog))?.reason).toContain('Rock (2), Blues (1)');
  });

  it('finds the catalog and Deezer through the lead artist of a collaboration', () => {
    expect(
      proposeGenre(song({ author: 'Kult feat. Sanah' }), context({ Kult: ['Metal'] }))
    ).toMatchObject({ value: 'Metal' });
    const catalog = [song({ id: 'a', category: 'Polish Rock' })];
    expect(proposeGenre(song({ author: 'Kult & Friends' }), context({}, catalog))).toMatchObject({
      value: 'Polish Rock',
    });
  });

  it('prefers the catalog over Deezer even when Deezer is surer', () => {
    const catalog = [song({ id: 'a', category: 'Blues' }), song({ id: 'b', category: 'Rock' })];
    expect(proposeGenre(song(), context({ Kult: ['Metal'] }, catalog))?.source).toBe(
      'catalog:same-artist'
    );
  });

  it('is the same for a 10 000 character title and does not mutate the song', () => {
    const input = Object.freeze(song({ title: 'a'.repeat(10_000) }));
    expect(proposeGenre(input, context({ Kult: ['Metal'] }))).toMatchObject({ value: 'Metal' });
  });
});
