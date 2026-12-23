/**
 * admin-dashboard-queries: filters, mapping and error paths, with the server
 * client's transport (`@supabase/ssr`, `next/headers`) replaced by a recording
 * fake; lib/supabase/server itself runs for real (the RLS side is covered by the RLS suites).
 */

import { createServerClient } from '@supabase/ssr';

import { logger } from '@/lib/logger';

import { getPendingInvites, getPlatformPulse, getRecentUsers } from './admin-dashboard-queries';

jest.mock('next/headers', () => ({
  cookies: jest.fn(async () => ({ get: () => undefined, getAll: () => [], set: jest.fn() })),
}));
jest.mock('@supabase/ssr', () => ({ createServerClient: jest.fn() }));

type Result = {
  data?: unknown[] | null;
  count?: number | null;
  error?: { message: string } | null;
};
type Call = { table: string; method: string; args: unknown[] };

const results = new Map<string, Result[]>();
const calls: Call[] = [];

/** Chainable query: records filters, resolves to the next canned result for its table. */
function query(table: string) {
  const mine: Call[] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'not', 'order', 'limit']) {
    builder[method] = (...args: unknown[]) => {
      const call = { table, method, args };
      mine.push(call);
      calls.push(call);
      return builder;
    };
  }
  builder.then = (resolve: (r: Result) => unknown) =>
    resolve(results.get(table)?.shift() ?? { data: [], count: 0, error: null });
  return builder;
}

function callsOn(table: string, method: string): unknown[][] {
  return calls.filter((c) => c.table === table && c.method === method).map((c) => c.args);
}

let warn: jest.SpyInstance;

beforeEach(() => {
  results.clear();
  calls.length = 0;
  (createServerClient as jest.Mock).mockReturnValue({ from: (table: string) => query(table) });
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

describe('getPlatformPulse', () => {
  it('maps each count and filters students, teachers and soft-deleted content', async () => {
    results.set('profiles', [{ count: 10 }, { count: 7 }, { count: 2 }]);
    results.set('songs', [{ count: 40 }]);
    results.set('lessons', [{ count: 90 }]);

    await expect(getPlatformPulse()).resolves.toEqual({
      totalUsers: 10,
      totalStudents: 7,
      totalTeachers: 2,
      totalSongs: 40,
      totalLessons: 90,
    });
    expect(callsOn('profiles', 'eq')).toEqual([
      ['is_student', true],
      ['is_teacher', true],
    ]);
    expect(callsOn('songs', 'is')).toEqual([['deleted_at', null]]);
    expect(callsOn('lessons', 'is')).toEqual([['deleted_at', null]]);
    for (const [, opts] of callsOn('songs', 'select')) {
      expect(opts).toEqual({ count: 'exact', head: true });
    }
  });

  it('reports zero for every missing count', async () => {
    results.set('profiles', [{ count: null }, {}, { count: null }]);
    results.set('songs', [{ count: null }]);
    results.set('lessons', [{}]);

    await expect(getPlatformPulse()).resolves.toEqual({
      totalUsers: 0,
      totalStudents: 0,
      totalTeachers: 0,
      totalSongs: 0,
      totalLessons: 0,
    });
  });
});

describe('getRecentUsers', () => {
  it('skips deleted profiles, orders newest first and uses the default limit of 10', async () => {
    await getRecentUsers();

    expect(callsOn('profiles', 'is')).toEqual([['deleted_at', null]]);
    expect(callsOn('profiles', 'order')).toEqual([['created_at', { ascending: false }]]);
    expect(callsOn('profiles', 'limit')).toEqual([[10]]);
  });

  it('passes a custom limit and maps rows, turning missing names and emails into null', async () => {
    results.set('profiles', [
      {
        data: [
          { id: 'a', full_name: 'Ann', email: 'a@x.pl', created_at: '2026-12-02', extra: 'x' },
          { id: 'b', full_name: null, email: undefined, created_at: '2026-12-01' },
        ],
      },
    ]);

    const users = await getRecentUsers(2);

    expect(callsOn('profiles', 'limit')).toEqual([[2]]);
    expect(users).toEqual([
      { id: 'a', full_name: 'Ann', email: 'a@x.pl', created_at: '2026-12-02' },
      { id: 'b', full_name: null, email: null, created_at: '2026-12-01' },
    ]);
  });

  it('returns an empty list when there are no rows', async () => {
    results.set('profiles', [{ data: null }]);
    await expect(getRecentUsers()).resolves.toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs the error and returns an empty list when the query fails', async () => {
    results.set('profiles', [{ data: null, error: { message: 'denied' } }]);

    await expect(getRecentUsers()).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.any(String), { error: 'denied' });
  });
});

describe('getPendingInvites', () => {
  it('only asks for unclaimed, non-deleted profiles that have an email, newest first', async () => {
    await getPendingInvites();

    expect(callsOn('profiles', 'is')).toEqual([
      ['user_id', null],
      ['deleted_at', null],
    ]);
    expect(callsOn('profiles', 'not')).toEqual([['email', 'is', null]]);
    expect(callsOn('profiles', 'order')).toEqual([['created_at', { ascending: false }]]);
    expect(callsOn('profiles', 'limit')).toEqual([[6]]);
  });

  it('maps rows to invites, honours a custom limit and drops rows without an email', async () => {
    results.set('profiles', [
      {
        data: [
          { id: 'a', email: 'a@x.pl', created_at: '2026-12-02' },
          { id: 'b', email: null, created_at: '2026-12-01' },
        ],
      },
    ]);

    const invites = await getPendingInvites(3);

    expect(callsOn('profiles', 'limit')).toEqual([[3]]);
    expect(invites).toEqual([{ id: 'a', email: 'a@x.pl', createdAt: '2026-12-02' }]);
  });

  it('returns an empty list when there are no rows', async () => {
    results.set('profiles', [{ data: null }]);
    await expect(getPendingInvites()).resolves.toEqual([]);
  });

  it('logs the error and returns an empty list when the query fails', async () => {
    results.set('profiles', [{ data: null, error: { message: 'timeout' } }]);

    await expect(getPendingInvites()).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.any(String), { error: 'timeout' });
  });
});
