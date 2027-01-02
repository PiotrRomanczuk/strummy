import { readdirSync, readFileSync } from 'fs';
import path from 'path';

import databaseTeardown from '@/lib/testing/rls/jest.global-teardown';
import {
  RLS_EMAIL_DOMAIN,
  rlsSongTitle,
  rlsUserMetadata,
  setRlsRunStartedAt,
} from '@/lib/testing/rls/run-marker';
import browserTeardown from '@/tests/global-teardown';
import {
  type CreatedRows,
  DERIVED_ROWS,
  DERIVED_TABLES,
  formatLeaks,
  type LeakOptions,
  leaksAmong,
  watchedTables,
} from '@/tests/helpers/leak-check';

/** What the database of both teardowns below holds, by table, and a table it refuses to read. */
const mockStored: Record<string, Record<string, unknown>[]> = {};
let mockUnreadable = '';
const mockEmpty = () => Object.keys(mockStored).forEach((table) => delete mockStored[table]);
const mockAnswer = (table: string, rows: unknown[]) =>
  table === mockUnreadable
    ? { data: null, error: { message: 'refused' } }
    : { data: rows, error: null };
const mockDatabase = {
  auth: {
    admin: {
      listUsers: async ({ page, perPage }: { page: number; perPage: number }) => {
        const users = (mockStored['auth.users'] ?? []).slice((page - 1) * perPage, page * perPage);
        const { data, error } = mockAnswer('auth.users', users);
        return { data: { users: data ?? [] }, error };
      },
    },
  },
  // Filters, sorts and cuts as the database does, so a wrong column or a missing page shows.
  from: (table: string) => {
    let rows = mockStored[table] ?? [];
    const query = {
      select: (columns: string) => {
        if (columns !== '*') rows = rows.map(({ id, created_at }) => ({ id, created_at }));
        return query;
      },
      gte: (column: string, value: string) => {
        rows = rows.filter((row) => String(row[column] ?? '') >= value);
        return query;
      },
      neq: (column: string, value: string) => {
        rows = rows.filter((row) => row[column] !== value);
        return query;
      },
      order: (column: string) => {
        rows = [...rows].sort((a, b) => (String(a[column]) < String(b[column]) ? -1 : 1));
        return query;
      },
      // The API hands out at most `max_rows` (supabase/config.toml), whatever is asked for.
      range: async (from: number, to: number) =>
        mockAnswer(table, rows.slice(from, Math.min(to + 1, from + 1000))),
    };
    return query;
  },
};
jest.mock('@/tests/helpers/cleanup', () => ({
  cleanupAllTestData: async () => mockEmpty(), // a check that comes after it finds nothing
  getSupabaseClient: () => mockDatabase,
}));
jest.mock('@/tests/helpers/sql-cleanup', () => ({ runSqlCleanup: async () => {} }));
jest.mock('@/tests/helpers/stale-test-data', () => ({
  sweepStaleTestData: async () => ({ deleted: {}, errors: [] }),
}));
jest.mock('@/lib/testing/rls/jest.setup-env', () => ({}));
jest.mock('@/lib/testing/rls/env', () => ({ isRlsTestEnvAvailable: () => true }));
jest.mock('@/lib/testing/rls/clients', () => ({ createServiceClient: () => mockDatabase }));
jest.mock('@/lib/testing/rls/sweep', () => ({
  sweepRlsData: async () => ({ users: 0, songs: 0, errors: [] }),
}));

// The leak check reads its table list from the generated types. If their
// layout changes and the parser finds nothing, the check passes on every run
// while watching no table at all — this test is what notices.
describe('leak check table list', () => {
  const watched = watchedTables();
  const names = watched.map((table) => table.name);

  it('watches the tables specs create rows in', () => {
    for (const table of [
      'songs',
      'lessons',
      'assignments',
      'profiles',
      'api_keys',
      'teacher_leads',
    ]) {
      expect(names).toContain(table);
    }
    expect(watched.length).toBeGreaterThan(30);
  });

  it('labels rows with a column a person can recognise', () => {
    expect(watched.find((table) => table.name === 'songs')?.label).toBe('title');
    expect(watched.find((table) => table.name === 'profiles')?.label).toBe('email');
  });

  it('leaves out logs written as a side effect', () => {
    expect(names.some((name) => name.startsWith('audit_log'))).toBe(false);
    for (const table of DERIVED_TABLES) expect(names).not.toContain(table);
  });

  it('every derived table exists, so a renamed one cannot hide a real table', () => {
    const source = readFileSync('database.types.ts', 'utf8');
    for (const table of DERIVED_TABLES) expect(source).toContain(`      ${table}: {`);
  });

  it('skips only the derived rows of a table it still watches', () => {
    for (const table of Object.keys(DERIVED_ROWS)) expect(names).toContain(table);
    expect(DERIVED_ROWS.lesson_credit_entries).toEqual({ column: 'reason', value: 'lesson' });
  });

  it('prints the table, the count and a sample', () => {
    const text = formatLeaks([
      { table: 'songs', count: 3, rows: [{ id: 'a', label: 'E2E Song' }] },
    ]);
    expect(text).toContain('songs: 3');
    expect(text).toContain('a  E2E Song');
    expect(text).toContain('and 2 more');
  });
});

describe('a database suite at work while a browser run ends', () => {
  const suiteAddress = `rls-teacher-a@${RLS_EMAIL_DOMAIN}`;
  const table = (name: string, rows: CreatedRows['rows']): CreatedRows => ({
    table: { name, label: null },
    rows,
  });
  const created = [
    table('auth.users', [
      { id: 'suite account', email: suiteAddress, user_metadata: rlsUserMetadata() },
      { id: 'spec account', email: 'e2e-parent@dev.local', user_metadata: {} },
    ]),
    table('profiles', [
      { id: 'suite teacher', user_id: 'suite account' },
      { id: 'suite student just added', user_id: 'account not read', email: suiteAddress },
      { id: 'suite student without an account', user_id: null },
      { id: 'spec parent', user_id: 'spec account' },
      { id: 'spec student without an account', user_id: null },
    ]),
    // In this order an analysis is read before the song that ties it to the suite.
    table('song_analyses', [{ id: 'suite analysis', song_id: 'suite song' }]),
    table('songs', [
      { id: 'suite song', created_by: 'suite teacher' },
      { id: 'spec song', created_by: 'role teacher', title: 'E2E RLS song' },
      { id: 'song without an author', created_by: null },
    ]),
    table('lessons', [
      {
        id: 'suite lesson',
        teacher_id: 'suite teacher',
        student_id: 'suite student without an account',
      },
      // Whoever a suite's row names keeps their own row, when they have an account.
      { id: 'another suite lesson', teacher_id: 'suite teacher', student_id: 'spec parent' },
      {
        id: 'spec lesson',
        teacher_id: 'role teacher',
        student_id: 'spec student without an account',
      },
    ]),
  ];
  const listed = (rows: CreatedRows[], options?: LeakOptions) =>
    leaksAmong(rows, options).flatMap((leak) => leak.rows.map(({ id }) => id));

  it('the browser run lists its own rows, not the account of the suite and what hangs off it', () => {
    expect(listed(created, { ignoreDatabaseSuites: true })).toEqual([
      'spec account',
      'spec parent',
      'spec student without an account',
      'spec song',
      'song without an author',
      'spec lesson',
    ]);
  });

  it.each([
    ['an account', 'auth.users', { email: suiteAddress, user_metadata: {} }],
    ['an invited student', 'profiles', { email: null, invite_email: suiteAddress }],
    ['a lead', 'teacher_leads', { email: suiteAddress }],
    [
      'a demo account with a run id',
      'auth.users',
      { email: 'd', user_metadata: rlsUserMetadata() },
    ],
    ['a song without an author', 'songs', { title: rlsSongTitle('a'), created_by: null }],
  ])('%s, marked by the suites, is theirs', (_what, name, row) => {
    const rows = [table(name, [{ id: 'row', ...row }])];
    expect(listed(rows, { ignoreDatabaseSuites: true })).toEqual([]);
  });

  it('no file under tests/ writes a mark of the suites, so no spec hides behind one', () => {
    const files = readdirSync('tests', { recursive: true, encoding: 'utf8' }).filter((file) =>
      /\.(ts|sql|json)$/.test(file)
    );
    expect(files.length).toBeGreaterThan(100);
    // The domain, a text that begins like a title of theirs, or anything taken from their helpers.
    const suites = new RegExp(
      `${RLS_EMAIL_DOMAIN}|rlsRunId|['"\`]RLS (?!…)|from '.*testing/rls`,
      'i'
    );
    const found = files.filter((file) =>
      suites.test(readFileSync(path.join('tests', file), 'utf8'))
    );
    expect(found).toEqual([path.join('helpers', 'leak-check.ts')]); // the check itself
  });

  it('the check of the database suites lists every row', () => {
    expect(listed(created)).toEqual(created.flatMap(({ rows }) => rows.map(({ id }) => id)));
  });
});

describe('a run that ends while an account of a database suite is still there', () => {
  const START = '2027-01-02T00:00:00Z';
  const savedEnv = { ...process.env };
  const store = (...emails: string[]) => {
    const users = emails.map((email) => ({ id: email, email, created_at: '2027-01-02T00:01:00Z' }));
    mockStored['auth.users'] = users;
  };

  beforeEach(() => {
    process.env = { ...savedEnv, E2E_RUN_STARTED_AT: START, E2E_LEAK_CHECK: 'strict' };
    delete process.env.GITHUB_STEP_SUMMARY; // CI sets it: the report would land on its page
    setRlsRunStartedAt(START);
    mockEmpty();
    mockUnreadable = '';
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    process.env = savedEnv;
    jest.restoreAllMocks();
  });

  it('passes as a browser run, and fails on a row of its own', async () => {
    store(`rls-teacher-a@${RLS_EMAIL_DOMAIN}`);
    await expect(browserTeardown()).resolves.toBeUndefined();

    store(`rls-teacher-a@${RLS_EMAIL_DOMAIN}`, 'e2e-parent@dev.local');
    await expect(browserTeardown()).rejects.toThrow(/auth\.users: 1\n.*e2e-parent@dev\.local/);
  });

  it('fails as a run of the database suites', async () => {
    store(`rls-teacher-a@${RLS_EMAIL_DOMAIN}`);
    await expect(databaseTeardown()).rejects.toThrow(/left rows behind[^]*auth\.users: 1/);
  });

  it.each([
    ['a table cannot be read', () => (mockUnreadable = 'songs'), /songs: refused/],
    ['the accounts cannot be read', () => (mockUnreadable = 'auth.users'), /auth\.users: refused/],
    [
      'the start of the run is not known',
      () => {
        delete process.env.E2E_RUN_STARTED_AT;
        setRlsRunStartedAt('');
      },
      /E2E_RUN_STARTED_AT is not set|start time was not recorded/,
    ],
  ])('fails as either when %s', async (_what, breakIt, message) => {
    store('e2e-parent@dev.local');
    breakIt();
    await expect(browserTeardown()).rejects.toThrow(message);
    expect(mockStored).toEqual({}); // the cleanup still ran
    await expect(databaseTeardown()).rejects.toThrow(message);
  });

  it('reads every page, from the start of the run, without the derived rows', async () => {
    const during = { created_at: '2027-01-02T00:01:00Z', updated_at: '2027-01-02T00:01:00Z' };
    const before = { created_at: '2027-01-01T00:00:00Z', updated_at: '2027-01-02T00:01:00Z' };
    const many = (make: (n: number) => Record<string, unknown>) =>
      Array.from({ length: 1000 }, (_, n) => ({ ...make(n), ...during }));
    mockStored['auth.users'] = [
      ...many((n) => ({ id: `a${n}`, email: `rls-${n}@${RLS_EMAIL_DOMAIN}` })),
      { id: 'b', email: 'e2e-parent@dev.local', ...during },
      { id: 'c', email: 'teacher@dev.local', ...before },
    ];
    mockStored.songs = [
      { id: 'b', title: 'E2E left behind', created_by: 'role teacher', ...during },
      { id: 'c', title: 'older than the run', created_by: 'role teacher', ...before },
      ...many((n) => ({ id: `a${n}`, title: 'RLS', created_by: 'a1' })),
    ];
    mockStored.lesson_credit_entries = [{ id: 'd', reason: 'lesson', ...during }];
    await expect(browserTeardown()).rejects.toThrow(
      /still there:\n  auth\.users: 1\n    b  e2e-parent@dev\.local\n  songs: 1\n    b  E2E left behind$/
    );
  });
});
