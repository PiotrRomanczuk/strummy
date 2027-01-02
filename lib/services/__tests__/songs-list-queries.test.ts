/**
 * Which page of the songs list is asked for and shown, and what happens when a query fails: answers a real database
 * does not give on demand. Filters, order and the counts are tested in lib/services/songs-list-queries.rls.test.ts.
 */

import {
  getSongsForList,
  fetchAllRows,
  SONGS_PAGE_SIZE,
  type SongsListFilters,
} from '../songs-list-queries';

const mockGetSongsHandler = jest.fn();
jest.mock('@/app/api/song/handlers', () => ({
  applySongFilters: jest.requireActual('@/app/api/song/handlers').applySongFilters,
  getSongsHandler: (...args: unknown[]) => mockGetSongsHandler(...args),
}));

/** What the two counting queries answer. */
const mockCounted = jest.fn();
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const query: Record<string, unknown> = {
      then: (resolve: (answer: unknown) => void) => resolve(mockCounted()),
    };
    for (const step of ['select', 'is', 'eq', 'order', 'range']) query[step] = () => query;
    return { from: () => query };
  },
}));

const list = (filters: Partial<SongsListFilters> = {}) =>
  getSongsForList(
    { id: 'user-1' },
    { isAdmin: false, isTeacher: true, isStudent: false },
    { sort: 'newest', page: 1, ...filters }
  );
const askedPages = () => mockGetSongsHandler.mock.calls.map(([, , , params]) => params.page);

beforeEach(() => {
  jest.clearAllMocks();
  mockCounted.mockReturnValue({ data: [], error: null });
  mockGetSongsHandler.mockResolvedValue({ songs: [], count: 0 });
});

describe('getSongsForList', () => {
  it('gives the songs of the page asked for, with the total and the number of pages', async () => {
    const songs = [{ id: 'song-1' }, { id: 'song-2' }];
    mockGetSongsHandler.mockResolvedValue({ songs, count: 120 });

    expect(await list({ page: 2 })).toMatchObject({ songs, total: 120, page: 2, totalPages: 3 });
    expect(askedPages()).toEqual([2]);
    expect(mockGetSongsHandler.mock.calls[0][3]).toMatchObject({ limit: SONGS_PAGE_SIZE });
  });

  it.each([0, -3])('page %i is the first page', async (page) => {
    expect((await list({ page })).page).toBe(1);
    expect(askedPages()).toEqual([1]);
  });

  it('counts the songs it got when the database gives no total', async () => {
    mockGetSongsHandler.mockResolvedValue({ songs: [{ id: 'song-1' }] });
    expect(await list()).toMatchObject({ total: 1, totalPages: 1 });
  });

  it('a list without songs has one page', async () => {
    expect(await list()).toMatchObject({ songs: [], total: 0, totalPages: 1 });
  });

  describe('a page past the end', () => {
    const lastPage = [{ id: 'song-51' }];
    const levels = Array.from({ length: 51 }, (_, i) => ({ level: i ? 'beginner' : 'advanced' }));

    beforeEach(() => mockCounted.mockReturnValue({ data: levels, error: null }));

    it.each([
      ['an error', { error: 'Requested range not satisfiable', status: 500 }],
      ['no songs', { songs: [], count: 51 }],
    ])('shows the last page when the database answers with %s', async (_what, answer) => {
      mockGetSongsHandler.mockResolvedValueOnce(answer);
      mockGetSongsHandler.mockResolvedValueOnce({ songs: lastPage, count: 51 });

      const result = await list({ page: 9 });

      expect(askedPages()).toEqual([9, 2]);
      expect(result).toMatchObject({ songs: lastPage, page: 2, totalPages: 2, total: 51 });
    });

    it('counts only the chosen level when it looks for the last page', async () => {
      mockGetSongsHandler.mockResolvedValueOnce({ songs: [], count: 50 });
      await list({ level: 'beginner', page: 2 });
      expect(askedPages()).toEqual([2, 1]);
    });

    it('still throws when the page exists and the query failed', async () => {
      mockGetSongsHandler.mockResolvedValue({ error: 'canceling statement', status: 500 });
      await expect(list({ page: 2 })).rejects.toThrow(
        'songs list query failed: canceling statement'
      );
      expect(askedPages()).toEqual([2]);
    });
  });

  it('throws when the list query fails', async () => {
    mockGetSongsHandler.mockResolvedValue({ error: 'Unauthorized', status: 401 });
    await expect(list()).rejects.toThrow('songs list query failed: Unauthorized');
  });

  it('throws when a counting query fails', async () => {
    mockCounted.mockReturnValue({ data: null, error: { message: 'permission denied' } });
    await expect(list()).rejects.toThrow('songs breakdown query failed: permission denied');
  });
});

/** The loop itself, apart from the two counting queries that run it side by side. */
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
