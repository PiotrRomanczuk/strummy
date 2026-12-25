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

import { anonymizedEmailFor, isAnonymizedProfile } from '@/lib/auth/account-deletion.constants';
import {
  DONE_LIMIT,
  OPEN_LIMIT,
  listDeletionRequests,
  readDeletionRequests,
} from './account-deletion-requests';

type Result = { data?: unknown; count?: number; error?: { message: string } | null };

/** A chainable, awaitable stand-in for one PostgREST query; records the calls. */
function query(result: Result, calls: string[]) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'not', 'like', 'lte', 'order', 'limit', 'in']) {
    chain[method] = (...args: unknown[]) => {
      calls.push(`${method}(${JSON.stringify(args)})`);
      return chain;
    };
  }
  chain.then = (resolve: (r: Result) => unknown) =>
    resolve({ data: null, count: null, error: null, ...result } as Result);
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

const EMPTY = { requests: [], overdueCount: 0, openTruncated: false, doneTruncated: false };
const stored = (profileId: string, over: Record<string, unknown> = {}) => ({
  profile_id: profileId,
  carried_out_at: daysAgo(1),
  lessons_cancelled: 2,
  external_copies: { calendar_event_ids: ['ev1'] },
  checked_items: ['calendar', 'nonsense'],
  finished_at: null,
  admin: { full_name: 'Admin Person' },
  ...over,
});

/** The queries in the order the module sends them: open, done, overdue count, parents, outcomes. */
const answers = (open: unknown[], done: unknown[], count: number, more: Result[] = []) => [
  { data: open },
  { data: done },
  { count },
  ...more,
];

describe('isAnonymizedProfile', () => {
  it('is true only for the marker address of that very profile', () => {
    expect(isAnonymizedProfile('p1', anonymizedEmailFor('p1'))).toBe(true);
    expect(isAnonymizedProfile('p1', anonymizedEmailFor('p2'))).toBe(false);
    expect(isAnonymizedProfile('p1', 'p1@example.com')).toBe(false);
    expect(isAnonymizedProfile('p1', null)).toBe(false);
  });
});

describe('listDeletionRequests', () => {
  it('classifies each request and takes the overdue count from its own query', async () => {
    const open = [
      profile('wait', { deletion_requested_at: daysAgo(10) }),
      profile('due', { deletion_requested_at: daysAgo(31) }),
      profile('today', { deletion_requested_at: daysAgo(30) }),
      profile('teach', { is_teacher: true, deletion_requested_at: daysAgo(40) }),
      profile('adm', { is_admin: true }),
      profile('nostud', { is_student: false }),
      profile('parflag', { is_parent: true }),
      profile('parlink'),
    ];
    const done = [
      profile('done', { email: anonymizedEmailFor('done'), deletion_requested_at: daysAgo(50) }),
      profile('old', { email: anonymizedEmailFor('old'), deletion_requested_at: daysAgo(90) }),
    ];
    const { db, calls } = fakeDb(
      answers(open, done, 7, [{ data: [{ parent_id: 'parlink' }] }, { data: [stored('done')] }])
    );
    const list = await listDeletionRequests(db, NOW);
    expect(list).not.toBeNull();
    const byId = Object.fromEntries(list!.requests.map((r) => [r.profileId, r]));
    expect(byId.wait).toMatchObject({ state: 'waiting', daysLeft: 20, manualReason: null });
    expect(byId.due).toMatchObject({ state: 'due', daysLeft: -1, outcome: null });
    expect(byId.today).toMatchObject({ state: 'due', daysLeft: 0 });
    expect(byId.teach).toMatchObject({ state: 'manual', manualReason: 'teacher_or_admin' });
    expect(byId.adm.manualReason).toBe('teacher_or_admin');
    expect(byId.nostud.manualReason).toBe('not_a_student');
    expect(byId.parflag.manualReason).toBe('is_parent');
    expect(byId.parlink.manualReason).toBe('is_parent');
    expect(byId.done).toMatchObject({ state: 'done', email: null, manualReason: null });
    expect(byId.done.outcome).toEqual({
      profileId: 'done',
      carriedOutByName: 'Admin Person',
      carriedOutAt: daysAgo(1),
      lessonsCancelled: 2,
      externalCopies: expect.objectContaining({ calendarEventIds: ['ev1'] }),
      checkedItems: ['calendar'],
      finishedAt: null,
    });
    // Anonymised before records were kept: done, without a record.
    expect(byId.old).toMatchObject({ state: 'done', outcome: null });
    expect(byId.due.dueAt).toBe(
      new Date(new Date(daysAgo(31)).getTime() + 30 * 86_400_000).toISOString()
    );
    expect(list!.overdueCount).toBe(7);
    expect(list!.openTruncated).toBe(false);
    expect(list!.doneTruncated).toBe(false);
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
      'done',
    ]);
    expect(calls).toContain('not(["deletion_requested_at","is",null])');
    expect(calls).toContain('not(["email","like","deleted-%@anonymized.invalid"])');
    expect(calls).toContain('like(["email","deleted-%@anonymized.invalid"])');
    expect(calls).toContain(`lte(["deletion_requested_at","${daysAgo(30)}"])`);
    expect(calls).toContain(`limit([${OPEN_LIMIT + 1}])`);
    expect(calls).toContain(`limit([${DONE_LIMIT + 1}])`);
    expect(calls.some((c) => c.startsWith('in(["parent_id"'))).toBe(true);
    expect(calls.some((c) => c.startsWith('in(["profile_id"'))).toBe(true);
  });

  it('never lets done requests push open ones out, and says when a list is cut', async () => {
    const open = Array.from({ length: OPEN_LIMIT + 1 }, (_, i) =>
      profile(`o${i}`, { deletion_requested_at: daysAgo(40) })
    );
    const done = Array.from({ length: DONE_LIMIT + 1 }, (_, i) =>
      profile(`d${i}`, { email: anonymizedEmailFor(`d${i}`) })
    );
    const { db } = fakeDb(answers(open, done, 500, [{ data: [] }, { data: [] }]));
    const list = await listDeletionRequests(db, NOW);
    const states = list!.requests.map((r) => r.state);
    expect(states.filter((s) => s === 'due')).toHaveLength(OPEN_LIMIT);
    expect(states.filter((s) => s === 'done')).toHaveLength(DONE_LIMIT);
    expect(list).toMatchObject({ overdueCount: 500, openTruncated: true, doneTruncated: true });
  });

  it('skips the detail lookups when there are no requests', async () => {
    const { db, calls } = fakeDb(answers([], [], 0));
    expect(await listDeletionRequests(db, NOW)).toEqual(EMPTY);
    expect(calls.filter((c) => c.startsWith('from('))).toHaveLength(3);
  });

  it.each([
    ['the open list', [{ error: { message: 'boom' } }, { data: [] }, { count: 0 }]],
    ['the done list', [{ data: [] }, { error: { message: 'boom' } }, { count: 0 }]],
    ['the overdue count', [{ data: [] }, { data: [] }, { error: { message: 'boom' } }]],
  ])('returns null and logs when %s fails', async (_what, results) => {
    const { db } = fakeDb(results as Result[]);
    expect(await listDeletionRequests(db, NOW)).toBeNull();
    expect(logError).toHaveBeenCalled();
  });

  it('returns null when the parent or outcome lookup fails', async () => {
    const parents = fakeDb(answers([profile('a')], [], 0, [{ error: { message: 'boom' } }]));
    expect(await listDeletionRequests(parents.db, NOW)).toBeNull();
    const done = [profile('d', { email: anonymizedEmailFor('d') })];
    const outcomes = fakeDb(answers([], done, 0, [{ error: { message: 'boom' } }]));
    expect(await listDeletionRequests(outcomes.db, NOW)).toBeNull();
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
    const { db } = fakeDb(answers([], [], 0));
    expect(await readDeletionRequests(async () => db)).toEqual({ list: EMPTY });
  });
});
