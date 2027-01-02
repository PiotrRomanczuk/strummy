/**
 * When a suite that checks a migration may skip itself (skipping where the
 * migration is there would leave the check green without having run), and which
 * database the queries may go to.
 */
import { execFileSync } from 'node:child_process';

import { isMigrationApplied, readRlsDbUrl } from './catalog';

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

const DEV_URL = 'postgresql://postgres@127.0.0.1:55322/postgres';
const OLD_ENV = process.env;

beforeEach(() => {
  process.env = { ...OLD_ENV, RLS_TEST_DB_URL: DEV_URL };
});

afterAll(() => {
  process.env = OLD_ENV;
});

describe('readRlsDbUrl', () => {
  it('gives the dev database, and nothing when no address is set', () => {
    expect(readRlsDbUrl()).toBe(DEV_URL);
    delete process.env.RLS_TEST_DB_URL;
    expect(readRlsDbUrl()).toBeNull();
  });

  it('refuses a production address, without its password in the message', () => {
    process.env.RLS_TEST_DB_URL = 'postgresql://postgres:hidden@192.168.1.75:54322/postgres';
    expect(() => readRlsDbUrl()).toThrow(/points at production \(192\.168\.1\.75\)/);
    expect(() => readRlsDbUrl()).not.toThrow(/hidden/);
  });
});

describe('isMigrationApplied', () => {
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
