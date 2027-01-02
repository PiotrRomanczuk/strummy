/**
 * The admin dashboard's reads when the database fails or answers with nothing:
 * scripted here, because a real one does not do so on demand. Who is counted and
 * listed: admin-dashboard-queries.rls.test.ts.
 */
import { createServerClient } from '@supabase/ssr';

import { logger } from '@/lib/logger';
import { fakeSupabase, type QueryResult } from '@/lib/testing/query-chain-mock';

import { getPendingInvites, getPlatformPulse, getRecentUsers } from './admin-dashboard-queries';

jest.mock('next/headers', () => ({
  cookies: jest.fn(async () => ({ get: () => undefined, getAll: () => [], set: jest.fn() })),
}));
jest.mock('@supabase/ssr', () => ({ createServerClient: jest.fn() }));

const answer = (script: Record<string, QueryResult[]>) => {
  const { client, calls } = fakeSupabase(script);
  jest.mocked(createServerClient).mockReturnValue(client as never);
  return calls;
};

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe('getPlatformPulse', () => {
  it('shows zero for a count it did not get, and the others as they are', async () => {
    answer({
      profiles: [{ count: 10 }, { count: null, error: { message: 'timeout' } }, { count: 2 }],
      songs: [{ count: null }],
      lessons: [{ count: 90 }],
    });
    expect(await getPlatformPulse()).toEqual({
      totalUsers: 10,
      totalStudents: 0,
      totalTeachers: 2,
      totalSongs: 0,
      totalLessons: 90,
    });
  });

  // The numbers are right without `head` too, but each count then brings up to 1000 rows.
  it('asks for five counts and no rows', async () => {
    const calls = answer({});
    await getPlatformPulse();
    const selects = ['profiles', 'songs', 'lessons'].flatMap((table) => calls(table, 'select'));
    expect(selects).toEqual(Array(5).fill(['id', { count: 'exact', head: true }]));
  });
});

describe.each([
  ['getRecentUsers', getRecentUsers, '[admin-dashboard] recent users error'],
  ['getPendingInvites', getPendingInvites, '[admin-dashboard] invites error'],
])('%s', (_name, read, message) => {
  it('logs a failed query and returns an empty list', async () => {
    answer({ profiles: [{ data: null, error: { message: 'timeout' } }] });
    expect(await read()).toEqual([]);
    expect(warn.mock.calls).toEqual([[message, { error: 'timeout' }]]);
  });

  it('returns an empty list for an answer without rows, and logs nothing', async () => {
    answer({ profiles: [{ data: null }] });
    expect(await read()).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });
});
