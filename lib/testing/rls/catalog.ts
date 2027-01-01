/**
 * Direct, read-only SQL for the RLS suites — for what PostgREST cannot show:
 * the catalog (default privileges, grants) and `strummy_ops` (which migrations
 * a database has had).
 *
 * Opt-in: RLS_TEST_DB_URL is a Postgres connection string for the DEV stack's
 * database (port 55322 on the LAN host, not the API's 55321). It is never
 * derived from the Supabase URL or keys, so a suite cannot inherit a
 * production database; a production address is refused (tests/helpers/prod-guard.ts).
 *
 * Every query runs in a READ ONLY transaction, in a short-lived child process.
 * Synchronous on purpose: Jest decides `describe` vs `describe.skip` while it
 * collects a file, before anything can be awaited — a suite that depends on
 * the database's state has to read that state then. The URL goes to the child
 * through its environment, never its arguments, so it is not in error messages.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { isProductionUrl } from '@/tests/helpers/prod-guard';

const ROOT = path.resolve(__dirname, '../../..');

// Runs in the child, from the repo root (where `pg` resolves): the query and its
// parameters come in on stdin, the rows go out on stdout as JSON.
const CHILD_SCRIPT = `
const { Client } = require('pg');
let input = '';
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', async () => {
  const { sql, params } = JSON.parse(input);
  const client = new Client({ connectionString: process.env.RLS_SQL_URL, connectionTimeoutMillis: 10000 });
  try {
    await client.connect();
    await client.query('begin read only');
    const { rows } = await client.query(sql, params);
    process.stdout.write(JSON.stringify(rows));
  } catch (error) {
    process.stderr.write(String(error && error.message));
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => undefined);
  }
});`;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'an unparseable address';
  }
}

/** RLS_TEST_DB_URL, or null when unset. Throws on a production database. */
export function readRlsDbUrl(): string | null {
  const url = process.env.RLS_TEST_DB_URL ?? '';
  if (!url) return null;
  if (isProductionUrl(url)) {
    throw new Error(
      `RLS_TEST_DB_URL points at production (${hostOf(url)}). ` +
        "Point it at the dev stack's database (StrummyDevelopment, port 55322)."
    );
  }
  return url;
}

/** Rows of one read-only query. Throws when the URL is unset or the query fails. */
export function querySync<T>(sql: string, params: unknown[] = []): T[] {
  const url = readRlsDbUrl();
  if (!url) {
    throw new Error('querySync(): RLS_TEST_DB_URL is not set — gate the suite on readRlsDbUrl().');
  }
  const out = execFileSync(process.execPath, ['-e', CHILD_SCRIPT], {
    cwd: ROOT,
    input: JSON.stringify({ sql, params }),
    env: { PATH: process.env.PATH ?? '', NODE_ENV: process.env.NODE_ENV, RLS_SQL_URL: url },
    encoding: 'utf8',
    timeout: 30_000,
  });
  return JSON.parse(out) as T[];
}

/**
 * True when migrate-db.sh recorded `version` as applied to this database. A
 * migration applied by hand without that record reads as not applied. A stack
 * without the bookkeeping table (CI, a cloud session) was built from every file
 * in supabase/migrations at once, so there each version is applied.
 */
export function isMigrationApplied(version: string): boolean {
  const [bookkeeping] = querySync<{ has_table: boolean }>(
    "select to_regclass('strummy_ops.applied_migrations') is not null as has_table"
  );
  if (!bookkeeping?.has_table) return true;
  const rows = querySync<{ version: string }>(
    'select version from strummy_ops.applied_migrations where version = $1',
    [version]
  );
  return rows.length > 0;
}
