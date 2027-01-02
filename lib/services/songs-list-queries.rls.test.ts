/**
 * The songs list against the real API: what a mock cannot show. Every song is on exactly one page, a page past the end
 * is the last page, and each count beside the list is the number of songs the filter opens.
 *
 * A search for this suite's token keeps the rest of the library out. The difficulty filter alone is tested in
 * lib/testing/rls/__tests__/songs-list-difficulty.rls.test.ts.
 */

import { actAs, describeIfRls, rlsSongTitle, seedTwoTeachers } from '@/lib/testing/rls';
import type { TwoTeacherFixture } from '@/lib/testing/rls';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';

import { getSongsForList, SONGS_PAGE_SIZE, type SongsListFilters } from './songs-list-queries';

const token = `list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const ROLES = { isAdmin: false, isTeacher: true, isStudent: false };

/** 110 songs, three pages: 60 beginner Rock, 40 advanced (every other one Rock), 10 with no level and no genre. */
const SONGS = Array.from({ length: 110 }, (_, i) => ({
  title: rlsSongTitle(`${token} ${String(i).padStart(3, '0')}`),
  author: i < 5 ? 'Żółć (live)' : 'RLS',
  level: i < 60 ? 'beginner' : i < 100 ? 'advanced' : null,
  category: i < 60 || (i < 100 && i % 2) ? 'Rock' : i < 100 ? 'Pop' : null,
  key: i < 7 ? 'Bb' : 'C',
}));

describeIfRls('getSongsForList — paging and counts', () => {
  let fx: TwoTeacherFixture;

  const list = (filters: Partial<SongsListFilters> = {}) =>
    getSongsForList({ id: fx.teacherA.userId }, ROLES, {
      sort: 'newest',
      page: 1,
      search: token,
      ...filters,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { error } = await fx.service.from('songs').insert(SONGS);
    if (error) throw new Error(`seed songs failed: ${error.message}`);
    await actAs(fx.teacherA);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const { error } = await fx.service.from('songs').delete().like('title', `%${token}%`);
    if (error) throw new Error(`songs cleanup failed: ${error.message}`);
    await fx.cleanup();
  });

  it.each(['level_asc', 'level_desc', 'author_desc', 'key_asc', 'newest'] as const)(
    'sorted by %s, the three pages hold every song once',
    async (sort) => {
      const pages = [
        await list({ sort }),
        await list({ sort, page: 2 }),
        await list({ sort, page: 3 }),
      ];
      expect(pages.map((page) => page.songs.length)).toEqual([50, 50, 10]);
      expect(new Set(pages.flatMap((page) => page.songs.map((song) => song.id))).size).toBe(110);
    }
  );

  it.each([
    [99, {}, 3],
    // Exactly two full pages: the third is empty, not an error.
    [3, { level: 'beginner', key: 'C' } as const, 2],
    [2, { search: `${token} no such song` }, 1],
  ])('page %i of %j is page %i, the last one', async (page, filters, last) => {
    const result = await list({ ...filters, page });
    expect(result.page).toBe(last);
    expect(result.totalPages).toBe(last);
    expect(result.songs).toEqual((await list({ ...filters, page: last })).songs);
  });

  it('each level count is the number of songs that level opens, within the open genre', async () => {
    for (const category of [undefined, 'Rock', 'Pop']) {
      const { breakdown } = await list({ category });
      for (const level of ['starter', 'beginner', 'advanced'] as const) {
        const { total } = await list({ category, level });
        expect([category, level, breakdown[level]]).toEqual([category, level, total]);
      }
    }
  });

  it('each genre count is the number of songs that genre opens, and "Any" counts them all', async () => {
    for (const level of [undefined, 'advanced'] as const) {
      const open = await list({ level, category: 'Rock' });
      expect(open.allCategoriesTotal).toBe((await list({ level })).total);
      for (const { category, count } of open.categories) {
        expect([category, count]).toEqual([category, (await list({ level, category })).total]);
      }
    }
  });

  it.each(['żółć', 'ŻÓŁĆ', '(live)', 'Żółć (live)'])(
    'the author box finds %p anywhere in the name, in any case',
    async (author) => {
      const { total, breakdown } = await list({ author });
      expect([total, breakdown.beginner]).toEqual([5, 5]);
    }
  );

  it('finds songs in a key with a flat', async () => {
    expect((await list({ key: 'Bb' })).total).toBe(7);
  });

  it('fits the page size the numbers above assume', () => {
    expect(SONGS_PAGE_SIZE).toBe(50);
  });
});

describeIfRls('getSongsForList — order, techniques and odd genres', () => {
  const small = `few-${token}`;
  let fx: TwoTeacherFixture;
  /** Labels by song id. */
  const label = new Map<string, string>();

  const list = (filters: Partial<SongsListFilters> = {}) =>
    getSongsForList({ id: fx.teacherA.userId }, ROLES, {
      sort: 'title',
      page: 1,
      search: `${small} song`,
      ...filters,
    });
  const labels = async (filters: Partial<SongsListFilters>) =>
    (await list(filters)).songs.map((song) => label.get(song.id)).join('');

  const seed = async (rows: Record<string, unknown>[]) => {
    const { data, error } = await fx.service.from('songs').insert(rows).select('id, title');
    if (error) throw new Error(`seed songs failed: ${error.message}`);
    for (const { id, title } of data) label.set(id, title.at(-1));
    return new Map(data.map(({ id, title }) => [title.at(-1) as string, id as string]));
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await actAs(fx.teacherA);
    // Every column puts the four songs in an order of its own. Minutes apart, not days: every run deletes test songs
    // older than two hours.
    const start = Date.now() - 10 * 60_000;
    const song = (name: string, minute: number, author: string, level: string, key: string) => ({
      title: `RLS ${small} song ${name}`,
      created_at: new Date(start + minute * 60_000).toISOString(),
      author,
      level,
      key,
      category: name === 'd' ? 'Pop' : 'Rock',
    });
    const ids = await seed([
      song('a', 3, 'Abba', 'intermediate', 'G'),
      song('b', 1, 'Dio', 'advanced', 'D'),
      song('c', 4, 'Cher', 'starter', 'Am'),
      song('d', 2, 'Blur', 'beginner', 'C'),
    ]);

    const played = (name: string, note_count: number, techniques: Record<string, number>) => ({
      song_id: ids.get(name),
      note_count,
      techniques,
    });
    const analysed = (name: string, barre_share: number) => ({
      song_id: ids.get(name),
      tool: 'rls',
      source_url: 'https://www.youtube.com/watch?v=Y7C21yNsw2g',
      analysis: { metrics: { bpm: 100, chords: 4, barre_share } },
    });
    const techniques = await fx.service.from('song_techniques').insert([
      played('a', 1000, { slide: 40 }),
      // Seven slides are too few to call it a slide song, however short it is.
      played('b', 500, { slide: 7, bend: 60 }),
      played('d', 10_000, { slide: 25 }),
    ]);
    const analyses = await fx.service
      .from('song_analyses')
      .insert([analysed('a', 0), analysed('b', 0), analysed('d', 0.9)]);
    const error = techniques.error ?? analyses.error;
    if (error) throw new Error(`seed techniques failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Techniques and analyses go with the songs.
    const { error } = await fx.service.from('songs').delete().like('title', `%${small}%`);
    if (error) throw new Error(`songs cleanup failed: ${error.message}`);
    await fx.cleanup();
  });

  it.each([
    ['newest', 'cadb'],
    ['oldest', 'bdac'],
    ['title', 'abcd'],
    ['title_desc', 'dcba'],
    ['author_asc', 'adcb'],
    ['author_desc', 'bcda'],
    // From the easiest level to the hardest, not by the alphabet.
    ['level_asc', 'cdab'],
    ['level_desc', 'badc'],
    // C, D, G, then the minor keys.
    ['key_asc', 'dbac'],
    ['key_desc', 'cabd'],
  ] as const)('sorts by %s', async (sort, expected) => {
    expect(await labels({ sort })).toBe(expected);
  });

  it('a technique keeps the songs that really use it, in the list and in both counts', async () => {
    const { songs, total, breakdown, categories } = await list({ technique: 'slide' });
    expect(songs.map((song) => label.get(song.id))).toEqual(['a', 'd']);
    expect(total).toBe(2);
    expect(breakdown).toEqual({
      starter: 0,
      beginner: 1,
      intermediate: 1,
      advanced: 0,
      unset: 0,
    });
    expect(new Map(categories.map((c) => [c.category, c.count]))).toEqual(
      new Map([
        ['Rock', 1],
        ['Pop', 1],
      ])
    );
  });

  it('a technique and a difficulty together keep only the songs that pass both', async () => {
    expect(await labels({ difficulty: 'no_barre' })).toBe('ab');
    expect(await labels({ technique: 'slide', difficulty: 'no_barre' })).toBe('a');
    expect(await labels({ technique: 'bend', difficulty: 'no_barre' })).toBe('b');
  });

  it('ignores spaces around a search, and a search of spaces is no search', async () => {
    expect(await labels({ search: `  ${small} song  ` })).toBe('abcd');
    const all = await withOnlyRows('songs', [...label.keys()], () => list({ search: '   ' }));
    expect(all.total).toBe(label.size);
    expect(all.allCategoriesTotal).toBe(label.size);
  });

  describe('genres typed in different ways', () => {
    const search = `${small} genre`;

    beforeAll(async () => {
      const typed = ['Pop', ' Rock', 'Rock ', 'Rock', null, '', '   '];
      await seed(
        typed.map((category, i) => ({
          title: `RLS ${search} ${i}`,
          author: 'RLS',
          category,
          level: i ? null : 'beginner',
        }))
      );
    });

    it('are one tab each, the biggest first; a song without a genre counts only under "All"', async () => {
      const { categories, allCategoriesTotal, breakdown } = await list({ search });
      expect(categories).toEqual([
        { category: 'Rock', count: 3 },
        { category: 'Pop', count: 1 },
      ]);
      expect(allCategoriesTotal).toBe(7);
      expect(breakdown).toMatchObject({ beginner: 1, unset: 6 });
    });

    // Known fault: the tab opens only the songs whose genre was typed without spaces.
    it.failing('open as many songs as the tab says', async () => {
      expect((await list({ search, category: 'Rock' })).total).toBe(3);
    });
  });
});
