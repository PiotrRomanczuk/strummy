import { readdirSync, readFileSync } from 'fs';
import path from 'path';

import databaseTeardown from '@/lib/testing/rls/jest.global-teardown';
import {
  RLS_EMAIL_DOMAIN,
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

/** What the database of both teardowns below holds, by table. */
const mockStored: Record<string, Record<string, unknown>[]> = {};
const mockDatabase = {
  auth: {
    admin: {
      listUsers: async () => ({ data: { users: mockStored['auth.users'] ?? [] }, error: null }),
    },
  },
  from: (table: string) => {
    const answer = Promise.resolve({ data: mockStored[table] ?? [], error: null });
    const query: Record<string, unknown> = { then: answer.then.bind(answer) };
    for (const step of ['select', 'gte', 'neq', 'order', 'range']) query[step] = () => query;
    return query;
  },
};
jest.mock('@/tests/helpers/cleanup', () => ({
  cleanupAllTestData: async () => {},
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
    // In this order a song is read before what ties it to the suite.
    table('song_analyses', [{ id: 'suite analysis', song_id: 'suite song' }]),
    table('songs', [
      { id: 'suite song', created_by: 'suite teacher' },
      { id: 'spec song', created_by: 'role teacher' },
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
  ])('%s with an address of the suites is theirs', (_what, name, row) => {
    const rows = [table(name, [{ id: 'row', ...row }])];
    expect(listed(rows, { ignoreDatabaseSuites: true })).toEqual([]);
  });

  it('a run id without such an address is not enough', () => {
    const account = { email: 'e2e-parent@dev.local', user_metadata: rlsUserMetadata() };
    const rows = [table('auth.users', [{ id: 'account', ...account }])];
    expect(listed(rows, { ignoreDatabaseSuites: true })).toEqual(['account']);
  });

  it('no file under tests/ writes an address of the suites, so no spec hides behind one', () => {
    const files = readdirSync('tests', { recursive: true, encoding: 'utf8' }).filter((file) =>
      file.endsWith('.ts')
    );
    expect(files.length).toBeGreaterThan(100);
    const found = files.filter((file) =>
      readFileSync(path.join('tests', file), 'utf8').includes(RLS_EMAIL_DOMAIN)
    );
    expect(found).toEqual([]);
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
});
