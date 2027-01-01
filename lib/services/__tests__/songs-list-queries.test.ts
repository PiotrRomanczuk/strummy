/**
 * Songs List Queries Tests
 *
 * Covers the songs-list service:
 *   - getSongsForList — handler delegation, sort mapping, paging, breakdown
 *
 * @see lib/services/songs-list-queries.ts
 */

import {
  getSongsForList,
  fetchAllRows,
  SONGS_PAGE_SIZE,
  type SongsListFilters,
} from '../songs-list-queries';

const mockGetSongsHandler = jest.fn();
const mockIdsWithTechnique = jest.fn();
jest.mock('@/lib/services/song-techniques-queries', () => ({
  getSongIdsWithTechnique: (...args: unknown[]) => mockIdsWithTechnique(...args),
}));
const mockIdsByDifficulty = jest.fn();
jest.mock('@/lib/services/song-difficulty-queries', () => ({
  getSongIdsByDifficulty: (...args: unknown[]) => mockIdsByDifficulty(...args),
}));
// The filters stay real: the counts must narrow by the same rules as the list.
jest.mock('@/app/api/song/handlers', () => ({
  applySongFilters: jest.requireActual('@/app/api/song/handlers').applySongFilters,
  getSongsHandler: (...args: unknown[]) => mockGetSongsHandler(...args),
}));

type BreakdownResult = { data: unknown; error: { message: string } | null };

type BreakdownQuery = {
  eq: (field: string, value: string) => BreakdownQuery;
  or: (filter: string) => BreakdownQuery;
  in: (field: string, values: string[]) => BreakdownQuery;
  order: (field: string) => BreakdownQuery;
  range: (from: number, to: number) => BreakdownQuery;
  then: (resolve: (result: BreakdownResult) => void) => void;
};

const mockBreakdownResult = jest.fn();
const mockBreakdownEq = jest.fn();
const mockBreakdownOr = jest.fn();
const mockBreakdownRange = jest.fn();
const mockBreakdownIn = jest.fn();

function mockMakeBreakdownQuery(): BreakdownQuery {
  const query: BreakdownQuery = {
    eq: (field, value) => {
      mockBreakdownEq(field, value);
      return query;
    },
    or: (filter) => {
      mockBreakdownOr(filter);
      return query;
    },
    in: (field, values) => {
      mockBreakdownIn(field, values);
      return query;
    },
    order: () => query,
    // Fixtures are small, so every test's single mocked page is already
    // shorter than fetchAllRows' page size — the loop stops after page one.
    range: (from, to) => {
      mockBreakdownRange(from, to);
      return query;
    },
    then: (resolve) => resolve(mockBreakdownResult() as BreakdownResult),
  };
  return query;
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      from: () => ({
        select: () => ({
          is: () => mockMakeBreakdownQuery(),
        }),
      }),
    })
  ),
}));

const user = { id: 'user-1' };
const teacherRoles = { isAdmin: false, isTeacher: true, isStudent: false };

const baseFilters: SongsListFilters = { sort: 'newest', page: 1 };

beforeEach(() => {
  jest.clearAllMocks();
  mockBreakdownResult.mockReturnValue({ data: [], error: null });
  mockGetSongsHandler.mockResolvedValue({ songs: [], count: 0 });
});

describe('getSongsForList', () => {
  it('returns songs, totals, and a level breakdown (newest sort)', async () => {
    const songs = [{ id: 'song-1' }, { id: 'song-2' }];
    mockGetSongsHandler.mockResolvedValue({ songs, count: 120 });
    mockBreakdownResult.mockReturnValue({
      data: [
        { level: 'beginner' },
        { level: 'beginner' },
        { level: 'intermediate' },
        { level: 'advanced' },
        { level: null },
        { level: 'expert' }, // unknown level → unset
      ],
      error: null,
    });

    const result = await getSongsForList(user, teacherRoles, {
      ...baseFilters,
      page: 2,
    });

    expect(result.songs).toEqual(songs);
    expect(result.total).toBe(120);
    expect(result.page).toBe(2);
    expect(result.totalPages).toBe(Math.ceil(120 / SONGS_PAGE_SIZE));
    expect(result.breakdown).toEqual({
      starter: 0,
      beginner: 2,
      intermediate: 1,
      advanced: 1,
      unset: 2,
    });
    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      { isAdmin: false, isTeacher: true },
      expect.objectContaining({
        sortBy: 'created_at',
        sortOrder: 'desc',
        page: 2,
        limit: SONGS_PAGE_SIZE,
        search: undefined,
      })
    );
    // no key/author/search filters → breakdown query untouched
    expect(mockBreakdownEq).not.toHaveBeenCalled();
    expect(mockBreakdownOr).not.toHaveBeenCalled();
  });

  it('narrows the list and both breakdowns to the songs that have the chosen technique', async () => {
    mockIdsWithTechnique.mockResolvedValue(['song-a', 'song-b']);

    await getSongsForList(user, teacherRoles, { ...baseFilters, technique: 'slide' });

    expect(mockIdsWithTechnique).toHaveBeenCalledWith(expect.anything(), 'slide');
    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      expect.anything(),
      expect.objectContaining({ ids: ['song-a', 'song-b'] })
    );
    // Level counts and genre counts: one `.in` each.
    expect(mockBreakdownIn.mock.calls).toEqual([
      ['id', ['song-a', 'song-b']],
      ['id', ['song-a', 'song-b']],
    ]);
  });

  it('narrows the list to the songs whose recording passes the difficulty rule', async () => {
    mockIdsByDifficulty.mockResolvedValue(['song-c']);

    await getSongsForList(user, teacherRoles, { ...baseFilters, difficulty: 'no_barre' });

    expect(mockIdsByDifficulty).toHaveBeenCalledWith(expect.anything(), 'no_barre');
    expect(mockIdsWithTechnique).not.toHaveBeenCalled();
    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      expect.anything(),
      expect.objectContaining({ ids: ['song-c'] })
    );
  });

  it('keeps only the songs both filters allow when technique and difficulty are set', async () => {
    mockIdsWithTechnique.mockResolvedValue(['song-a', 'song-b', 'song-c']);
    mockIdsByDifficulty.mockResolvedValue(['song-c', 'song-a', 'song-z']);

    await getSongsForList(user, teacherRoles, {
      ...baseFilters,
      technique: 'slide',
      difficulty: 'steady_strum',
    });

    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      expect.anything(),
      expect.objectContaining({ ids: ['song-a', 'song-c'] })
    );
  });

  it('asks for no ids and adds no id filter without a technique', async () => {
    await getSongsForList(user, teacherRoles, baseFilters);

    expect(mockIdsWithTechnique).not.toHaveBeenCalled();
    expect(mockIdsByDifficulty).not.toHaveBeenCalled();
    expect(mockBreakdownIn).not.toHaveBeenCalled();
    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      expect.anything(),
      expect.objectContaining({ ids: undefined })
    );
  });

  it('maps sort=title to title asc', async () => {
    await getSongsForList(user, teacherRoles, { ...baseFilters, sort: 'title' });

    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      expect.anything(),
      expect.objectContaining({ sortBy: 'title', sortOrder: 'asc' })
    );
  });

  it('maps sort=oldest to created_at asc', async () => {
    await getSongsForList(user, teacherRoles, { ...baseFilters, sort: 'oldest' });

    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      expect.anything(),
      expect.objectContaining({ sortBy: 'created_at', sortOrder: 'asc' })
    );
  });

  it('clamps page 0 to 1', async () => {
    const result = await getSongsForList(user, teacherRoles, {
      ...baseFilters,
      page: 0,
    });

    expect(result.page).toBe(1);
    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      expect.anything(),
      expect.objectContaining({ page: 1 })
    );
  });

  it('applies key/author/search filters to the breakdown query and trims search', async () => {
    await getSongsForList(
      user,
      { isAdmin: true, isTeacher: false, isStudent: false },
      {
        ...baseFilters,
        level: 'beginner',
        key: 'Am',
        author: 'Oasis',
        search: '  wonder  ',
      }
    );

    expect(mockBreakdownEq).toHaveBeenCalledWith('key', 'Am');
    // Level counts and genre counts: the same author and title search in each.
    expect(mockBreakdownOr.mock.calls.flat().sort()).toEqual([
      'author.imatch."***=Oasis"',
      'author.imatch."***=Oasis"',
      'title.imatch."***=wonder"',
      'title.imatch."***=wonder"',
    ]);
    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      { isAdmin: true, isTeacher: false },
      expect.objectContaining({
        level: 'beginner',
        key: 'Am',
        author: 'Oasis',
        search: 'wonder',
      })
    );
  });

  it('counts levels within the open genre, and genres within the chosen level', async () => {
    await getSongsForList(user, teacherRoles, {
      ...baseFilters,
      level: 'beginner',
      category: 'Rock',
    });

    expect(mockBreakdownEq.mock.calls).toEqual([
      ['category', 'Rock'],
      ['level', 'beginner'],
    ]);
  });

  describe('a page past the end', () => {
    const lastPage = [{ id: 'song-51' }];
    const levels = Array.from({ length: 51 }, (_, i) => ({ level: i ? 'beginner' : 'advanced' }));
    const askedPages = () => mockGetSongsHandler.mock.calls.map(([, , , params]) => params.page);

    beforeEach(() => mockBreakdownResult.mockReturnValue({ data: levels, error: null }));

    it.each([
      ['an error', { error: 'Requested range not satisfiable', status: 500 }],
      ['no songs', { songs: [], count: 51 }],
    ])('shows the last page when the database answers with %s', async (_what, answer) => {
      mockGetSongsHandler.mockResolvedValueOnce(answer);
      mockGetSongsHandler.mockResolvedValueOnce({ songs: lastPage, count: 51 });

      const result = await getSongsForList(user, teacherRoles, { ...baseFilters, page: 9 });

      expect(askedPages()).toEqual([9, 2]);
      expect(result).toMatchObject({ songs: lastPage, page: 2, totalPages: 2, total: 51 });
    });

    it('counts only the chosen level when it looks for the last page', async () => {
      mockGetSongsHandler.mockResolvedValueOnce({ songs: [], count: 50 });

      await getSongsForList(user, teacherRoles, { ...baseFilters, level: 'beginner', page: 2 });

      expect(askedPages()).toEqual([2, 1]);
    });

    it('still throws when the page exists and the query failed', async () => {
      mockGetSongsHandler.mockResolvedValue({ error: 'canceling statement', status: 500 });

      await expect(
        getSongsForList(user, teacherRoles, { ...baseFilters, page: 2 })
      ).rejects.toThrow('songs list query failed: canceling statement');
      expect(askedPages()).toEqual([2]);
    });
  });

  it('treats whitespace-only search as no search', async () => {
    await getSongsForList(user, teacherRoles, { ...baseFilters, search: '   ' });

    expect(mockBreakdownOr).not.toHaveBeenCalled();
    expect(mockGetSongsHandler).toHaveBeenCalledWith(
      expect.anything(),
      user,
      expect.anything(),
      expect.objectContaining({ search: undefined })
    );
  });

  it('falls back to songs.length when the handler returns no count', async () => {
    mockGetSongsHandler.mockResolvedValue({ songs: [{ id: 'song-1' }] });

    const result = await getSongsForList(user, teacherRoles, baseFilters);

    expect(result.total).toBe(1);
    expect(result.totalPages).toBe(1);
  });

  it('returns totalPages 1 for an empty result set', async () => {
    mockGetSongsHandler.mockResolvedValue({ songs: [] });

    const result = await getSongsForList(user, teacherRoles, baseFilters);

    expect(result.total).toBe(0);
    expect(result.totalPages).toBe(1);
  });

  it('counts null breakdown data as all zeros', async () => {
    mockBreakdownResult.mockReturnValue({ data: null, error: null });

    const result = await getSongsForList(user, teacherRoles, baseFilters);

    expect(result.breakdown).toEqual({
      starter: 0,
      beginner: 0,
      intermediate: 0,
      advanced: 0,
      unset: 0,
    });
  });

  it('throws when the songs handler returns an error', async () => {
    mockGetSongsHandler.mockResolvedValue({ error: 'Unauthorized', status: 401 });

    await expect(getSongsForList(user, teacherRoles, baseFilters)).rejects.toThrow(
      'songs list query failed: Unauthorized'
    );
  });

  it('throws when the breakdown query fails', async () => {
    mockBreakdownResult.mockReturnValue({
      data: null,
      error: { message: 'permission denied' },
    });

    await expect(getSongsForList(user, teacherRoles, baseFilters)).rejects.toThrow(
      'songs breakdown query failed: permission denied'
    );
  });
});

/**
 * The category tab strip is built from free text, so blanks have to be dropped
 * rather than shown as an unnamed tab. That `continue` was the last uncovered
 * branch in this file — invisible until the coverage lock ran on `main`.
 */
describe('category breakdown', () => {
  it('counts categories and orders them by frequency', async () => {
    mockBreakdownResult.mockReturnValue({
      data: [{ category: 'Rock' }, { category: 'Pop' }, { category: 'Rock' }, { category: 'Rock' }],
      error: null,
    });

    const { categories } = await getSongsForList(user, teacherRoles, baseFilters);

    expect(categories[0]).toEqual({ category: 'Rock', count: 3 });
    expect(categories[1]).toEqual({ category: 'Pop', count: 1 });
  });

  it('skips null, empty and whitespace-only categories', async () => {
    mockBreakdownResult.mockReturnValue({
      data: [{ category: null }, { category: '' }, { category: '   ' }, { category: 'Folk' }],
      error: null,
    });

    const result = await getSongsForList(user, teacherRoles, baseFilters);

    expect(result.categories).toEqual([{ category: 'Folk', count: 1 }]);
    // They still count under "All".
    expect(result.allCategoriesTotal).toBe(4);
  });

  it('trims surrounding whitespace so " Rock" and "Rock" are one tab', async () => {
    mockBreakdownResult.mockReturnValue({
      data: [{ category: ' Rock' }, { category: 'Rock ' }],
      error: null,
    });

    const { categories } = await getSongsForList(user, teacherRoles, baseFilters);

    expect(categories).toEqual([{ category: 'Rock', count: 2 }]);
  });
});

/**
 * Direct coverage of the pagination loop — the two breakdown queries above
 * run concurrently via Promise.all in getSongsForList, so driving the
 * multi-page branch through them would mean sequencing a single shared mock
 * across two interleaved callers. Testing fetchAllRows directly instead.
 */
describe('fetchAllRows', () => {
  const PAGE_SIZE = 1000;

  it('stops after the first short page', async () => {
    const fetchPage = jest.fn().mockResolvedValue({ data: [{ id: 1 }, { id: 2 }], error: null });

    const rows = await fetchAllRows(fetchPage, 'test query failed');

    expect(rows).toEqual([{ id: 1 }, { id: 2 }]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('keeps paging while a page comes back full, and requests the next range', async () => {
    const fullPage = Array.from({ length: PAGE_SIZE }, (_, i) => ({ id: i }));
    const lastPage = [{ id: PAGE_SIZE }];
    const fetchPage = jest
      .fn()
      .mockResolvedValueOnce({ data: fullPage, error: null })
      .mockResolvedValueOnce({ data: lastPage, error: null });

    const rows = await fetchAllRows(fetchPage, 'test query failed');

    expect(rows).toHaveLength(PAGE_SIZE + 1);
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchPage).toHaveBeenNthCalledWith(1, 0, PAGE_SIZE - 1);
    expect(fetchPage).toHaveBeenNthCalledWith(2, PAGE_SIZE, PAGE_SIZE * 2 - 1);
  });

  it('throws with the given context when a page errors', async () => {
    const fetchPage = jest
      .fn()
      .mockResolvedValue({ data: null, error: { message: 'permission denied' } });

    await expect(fetchAllRows(fetchPage, 'test query failed')).rejects.toThrow(
      'test query failed: permission denied'
    );
  });
});
