/**
 * The songs list against the real API: what a mock cannot show. Every song is on exactly one page, a page past the end
 * is the last page, and each count beside the list is the number of songs the filter opens.
 *
 * A search for this suite's token keeps the rest of the library out.
 */

import { actAs, describeIfRls, rlsSongTitle, seedTwoTeachers } from '@/lib/testing/rls';
import type { TwoTeacherFixture } from '@/lib/testing/rls';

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
