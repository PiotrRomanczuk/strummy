/**
 * When a suite that checks a migration may skip itself. Skipping where the
 * migration is there would leave the check green without having run.
 */
import { execFileSync } from 'node:child_process';

import { isMigrationApplied } from './catalog';

jest.mock('node:child_process', () => ({ execFileSync: jest.fn() }));

/** The database: its bookkeeping table, or null for a stack that has none. */
function databaseWith(recorded: string[] | null) {
  jest.mocked(execFileSync).mockImplementation((_file, _args, options) => {
    const { sql, params } = JSON.parse(String(options?.input));
    if (sql.includes('to_regclass')) return JSON.stringify([{ has_table: recorded !== null }]);
    if (recorded === null) throw new Error('relation "applied_migrations" does not exist');
    const rows = recorded.filter((version) => version === params[0]);
    return JSON.stringify(rows.map((version) => ({ version })));
  });
}

describe('isMigrationApplied', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    process.env = { ...OLD_ENV, RLS_TEST_DB_URL: 'postgresql://postgres@127.0.0.1:55322/postgres' };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it.each([
    ['yes when the version is recorded', ['20270101000000', '20270102000000'], true],
    ['no when only others are', ['20270101000000'], false],
    ['no when nothing is recorded yet', [], false],
    ['yes without bookkeeping: the stack was built from every migration file', null, true],
  ])('says %s', (_what, recorded, expected) => {
    databaseWith(recorded);

    expect(isMigrationApplied('20270102000000')).toBe(expected);
  });
});
