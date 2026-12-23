import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

jest.mock('server-only', () => ({}));
const logError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...a: unknown[]) => logError(...a), info: jest.fn() }),
  generateRequestId: () => 'req',
  runWithRequestContext: (_c: unknown, fn: () => unknown) => fn(),
}));
const mockRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockRoles() }));

import {
  anonymizedEmailFor,
  listDeletionRequests,
  readDeletionRequests,
} from './account-deletion-requests';

type Result = { data?: unknown; error?: { message: string } | null };

/** A chainable, awaitable stand-in for one PostgREST query; records the calls. */
function query(result: Result, calls: string[]) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'not', 'order', 'limit', 'in']) {
    chain[method] = (...args: unknown[]) => {
      calls.push(`${method}(${JSON.stringify(args)})`);
      return chain;
    };
  }
  chain.then = (resolve: (r: Result) => unknown) => resolve({ data: null, error: null, ...result });
  return chain;
}

function fakeDb(results: Result[]) {
  const calls: string[] = [];
  const db = {
    from: (table: string) => {
      calls.push(`from(${table})`);
      const next = results.shift();
      if (!next) throw new Error('unexpected query');
      return query(next, calls);
    },
  } as unknown as SupabaseClient<Database>;
  return { db, calls };
}

const NOW = new Date('2026-12-23T12:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const profile = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  full_name: `Person ${id}`,
  email: `${id}@example.com`,
  deletion_requested_at: daysAgo(10),
  is_admin: false,
  is_teacher: false,
  is_student: true,
  is_parent: false,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('listDeletionRequests', () => {
  it('classifies each request and counts the open ones past the term', async () => {
    const rows = [
      profile('wait', { deletion_requested_at: daysAgo(10) }),
      profile('due', { deletion_requested_at: daysAgo(31) }),
      profile('today', { deletion_requested_at: daysAgo(30) }),
      profile('teach', { is_teacher: true, deletion_requested_at: daysAgo(40) }),
      profile('adm', { is_admin: true }),
      profile('nostud', { is_student: false }),
      profile('parflag', { is_parent: true }),
      profile('parlink'),
      profile('done', { email: anonymizedEmailFor('done'), deletion_requested_at: daysAgo(50) }),
    ];
    const { db, calls } = fakeDb([{ data: rows }, { data: [{ parent_id: 'parlink' }] }]);
    const list = await listDeletionRequests(db, NOW);
    expect(list).not.toBeNull();
    const byId = Object.fromEntries(list!.requests.map((r) => [r.profileId, r]));
    expect(byId.wait).toMatchObject({ state: 'waiting', daysLeft: 20, manualReason: null });
    expect(byId.due).toMatchObject({ state: 'due', daysLeft: -1 });
    expect(byId.today).toMatchObject({ state: 'due', daysLeft: 0 });
    expect(byId.teach).toMatchObject({ state: 'manual', manualReason: 'teacher_or_admin' });
    expect(byId.adm.manualReason).toBe('teacher_or_admin');
    expect(byId.nostud.manualReason).toBe('not_a_student');
    expect(byId.parflag.manualReason).toBe('is_parent');
    expect(byId.parlink.manualReason).toBe('is_parent');
    expect(byId.done).toMatchObject({ state: 'done', email: null, manualReason: null });
    expect(byId.due.dueAt).toBe(
      new Date(new Date(daysAgo(31)).getTime() + 30 * 86_400_000).toISOString()
    );
    // due, today and the teacher (past term, manual): the alert counts open ones only.
    expect(list!.overdueCount).toBe(3);
    expect(list!.requests.map((r) => r.state)).toEqual([
      'due',
      'due',
      'manual',
      'manual',
      'manual',
      'manual',
      'manual',
      'waiting',
      'done',
    ]);
    expect(calls).toContain('not(["deletion_requested_at","is",null])');
    expect(calls.some((c) => c.startsWith('in(["parent_id"'))).toBe(true);
  });

  it('skips the parent lookup when there are no requests', async () => {
    const { db, calls } = fakeDb([{ data: [] }]);
    expect(await listDeletionRequests(db, NOW)).toEqual({ requests: [], overdueCount: 0 });
    expect(calls.filter((c) => c.startsWith('from('))).toHaveLength(1);
  });

  it('returns null and logs when the list read fails', async () => {
    const { db } = fakeDb([{ error: { message: 'boom' } }]);
    expect(await listDeletionRequests(db, NOW)).toBeNull();
    expect(logError).toHaveBeenCalled();
  });

  it('returns null when the parent lookup fails', async () => {
    const { db } = fakeDb([{ data: [profile('a')] }, { error: { message: 'boom' } }]);
    expect(await listDeletionRequests(db, NOW)).toBeNull();
  });
});

describe('readDeletionRequests', () => {
  const caller = (over: Record<string, unknown>) => ({
    user: { id: 'u' },
    profileId: 'p',
    isAdmin: false,
    isTeacher: false,
    isStudent: false,
    isParent: false,
    isDevelopment: false,
    ...over,
  });

  it.each([
    ['anonymous', { user: null, profileId: null }, 'Unauthorized'],
    ['a teacher', { isTeacher: true }, 'Forbidden'],
    ['a student', { isStudent: true }, 'Forbidden'],
  ])('refuses %s without reading', async (_who, over, error) => {
    mockRoles.mockResolvedValue(caller(over));
    const makeClient = jest.fn();
    expect(await readDeletionRequests(makeClient)).toEqual({ error });
    expect(makeClient).not.toHaveBeenCalled();
  });

  it('reads the list for an admin', async () => {
    mockRoles.mockResolvedValue(caller({ isAdmin: true }));
    const { db } = fakeDb([{ data: [] }]);
    expect(await readDeletionRequests(async () => db)).toEqual({
      list: { requests: [], overdueCount: 0 },
    });
  });
});
