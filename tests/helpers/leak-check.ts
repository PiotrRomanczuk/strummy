import * as fs from 'fs';
import * as path from 'path';

import type { SupabaseClient } from '@supabase/supabase-js';

import { RLS_EMAIL_DOMAIN } from '../../lib/testing/rls/run-marker';

/**
 * The rule (`.claude/rules/playwright-testing.md`): a spec deletes every row it
 * creates. This is its check: the rows created since the run started that are
 * still there when it ends.
 *
 * Why it exists: cleanup used to be a list of title and e-mail patterns, so
 * anything a spec named differently stayed. By 2026-11-27 the dev stack held
 * 406 sign-in accounts without a profile, 343 API keys and 1 101 leads.
 *
 * The dev stack is shared, so a concurrent run shows up here too. Every CI job
 * that writes to it runs on one self-hosted runner, one at a time, which is why
 * E2E_LEAK_CHECK=strict (Core flows, the full E2E job, the nightly) can fail the
 * run on a leftover. A local run only reports; one started during a CI run
 * would show up in that run's list.
 *
 * The database suites (`npm run test:rls`) use the same stack at any time, and end
 * with this check themselves. So a browser run leaves out what is theirs
 * (`ignoreDatabaseSuites`): every row with one of their marks (`run-marker.ts`), which
 * no file under `tests/` writes, and the rows that hang off it, such as lessons, links,
 * songs and the students without an account they teach. Still counted, because they
 * carry no mark: a lead or a profile with an address in another domain, a profile
 * without an address that no marked row names, a skill, a prompt template, a job's
 * record, and what names only a profile whose `created_at` a suite has set back.
 */

/** Written by triggers and the app as a side effect; trimmed by age, not per spec. */
export const DERIVED_TABLES = new Set([
  'agent_execution_logs',
  'ai_generations',
  'ai_usage_stats',
  'assignment_history',
  'auth_events',
  'auth_rate_limits',
  'in_app_notifications',
  'lesson_history',
  'notification_log',
  'notification_preferences',
  'notification_queue',
  'song_status_history',
  'system_logs',
  'user_history',
]);

/**
 * Rows of a watched table that a trigger derives from another table's rows.
 * A spec that only changes a setting can make the trigger delete and re-insert
 * such a row: it is new, but nobody created it. `lesson_credit_entries` with
 * `reason = 'lesson'` mirror lessons (`sync_lesson_credit_entry`,
 * `rebuild_lesson_credit_entries`); moving the billing start re-inserts the entry
 * of every older counted lesson. Manual,
 * purchase and refund entries stay watched.
 */
export const DERIVED_ROWS: Record<string, { column: string; value: string }> = {
  lesson_credit_entries: { column: 'reason', value: 'lesson' },
};

const LABEL_COLUMNS = ['title', 'name', 'email', 'full_name', 'label', 'notes'];
const SAMPLE = 20;
const PAGE = 1000;

export type Leak = { table: string; count: number; rows: { id: string; label: string }[] };

type WatchedTable = { name: string; label: string | null };

type Row = Record<string, unknown>;

/** The rows of one table created since the run started; sign-in accounts are `auth.users`. */
export type CreatedRows = { table: WatchedTable; rows: Row[] };

export type LeakOptions = { ignoreDatabaseSuites?: boolean };

/** Tables of `database.types.ts` that have `id` and `created_at`, minus the derived ones. */
export function watchedTables(
  typesFile = path.join(process.cwd(), 'database.types.ts')
): WatchedTable[] {
  const source = fs.readFileSync(typesFile, 'utf8');
  const tables = source.slice(source.indexOf('    Tables: {'), source.indexOf('    Views: {'));
  const watched: WatchedTable[] = [];
  for (const match of tables.matchAll(/^ {6}(\w+): \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/gm)) {
    const [, name, row] = match;
    const columns = [...row.matchAll(/^ {10}(\w+)\??:/gm)].map((column) => column[1]);
    if (name.startsWith('audit_log') || DERIVED_TABLES.has(name)) continue;
    if (!columns.includes('id') || !columns.includes('created_at')) continue;
    watched.push({ name, label: LABEL_COLUMNS.find((column) => columns.includes(column)) ?? null });
  }
  return watched;
}

/** The database server's clock, so a skewed local clock cannot hide or invent rows. */
export async function runStartedAt(supabaseUrl: string): Promise<string> {
  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/health`);
    const serverTime = Date.parse(response.headers.get('date') ?? '');
    // The header has one-second resolution; a row of the first second must count.
    if (!Number.isNaN(serverTime)) return new Date(serverTime - 1_000).toISOString();
  } catch {
    // Fall through to the local clock.
  }
  return new Date(Date.now() - 5_000).toISOString();
}

async function rowsSince(
  db: SupabaseClient,
  table: WatchedTable,
  since: string
): Promise<CreatedRows> {
  const derived = DERIVED_ROWS[table.name];
  const rows: Row[] = [];
  for (;;) {
    let query = db.from(table.name).select('*').gte('created_at', since);
    if (derived) query = query.neq(derived.column, derived.value);
    const { data, error } = await query.order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`leak check: ${table.name}: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) return { table, rows };
  }
}

async function accountsSince(db: SupabaseClient, since: string): Promise<CreatedRows> {
  const rows: Row[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(`leak check: auth.users: ${error.message}`);
    rows.push(
      ...data.users.filter((user) => user.created_at >= since).map((user) => ({ ...user }))
    );
    if (data.users.length < PAGE) return { table: { name: 'auth.users', label: 'email' }, rows };
  }
}

/**
 * A mark of `lib/testing/rls/run-marker.ts`: an address in their domain (an account, a
 * profile, an invited student, a lead), the run id of an account, a title like their songs'.
 */
const isMarkedBySuite = ({ email, invite_email, user_metadata, title }: Row) =>
  [email, invite_email].some((address) => String(address).endsWith(`@${RLS_EMAIL_DOMAIN}`)) ||
  Boolean((user_metadata as { rlsRunId?: string } | null)?.rlsRunId) ||
  String(title).startsWith('RLS ');

/**
 * Ids of the rows with a mark of the database suites, of every row that names
 * one of these ids in a column, and of a profile without an account that such a row
 * names. Step by step, to the end.
 */
function databaseSuiteIds(created: CreatedRows[]): Set<unknown> {
  const rows = created.flatMap((found) => found.rows);
  const profiles = created.find(({ table }) => table.name === 'profiles')?.rows ?? [];
  const noAccount = new Set(profiles.flatMap((row) => (row.user_id ? [] : [row.id])));
  const ids = new Set(rows.filter(isMarkedBySuite).map(({ id }) => id));
  for (let known = 0; known < ids.size;) {
    known = ids.size;
    for (const row of rows) {
      const values = Object.values(row);
      if (!values.some((value) => ids.has(value))) continue;
      for (const value of values) if (value === row.id || noAccount.has(value)) ids.add(value);
    }
  }
  return ids;
}

/** What a run left behind, out of every row created since it started. */
export function leaksAmong(created: CreatedRows[], options: LeakOptions = {}): Leak[] {
  const ignored = options.ignoreDatabaseSuites ? databaseSuiteIds(created) : new Set();
  return created.flatMap(({ table: { name, label }, rows }) => {
    const left = rows.filter((row) => !ignored.has(row.id));
    const sample = left.slice(0, SAMPLE).map((row) => ({
      id: String(row.id),
      label: label ? String(row[label] ?? '') : '',
    }));
    return left.length > 0 ? [{ table: name, count: left.length, rows: sample }] : [];
  });
}

/** Rows created at or after `since` that still exist, per table. Empty = the run cleaned up. */
export async function findLeaks(
  db: SupabaseClient,
  since: string,
  options: LeakOptions = {}
): Promise<Leak[]> {
  const created = await Promise.all([
    accountsSince(db, since),
    ...watchedTables().map((table) => rowsSince(db, table, since)),
  ]);
  return leaksAmong(created, options);
}

export function formatLeaks(leaks: Leak[]): string {
  return leaks
    .map((leak) => {
      const rows = leak.rows.map((row) => `    ${row.id}  ${row.label}`).join('\n');
      const more =
        leak.count > leak.rows.length ? `\n    … and ${leak.count - leak.rows.length} more` : '';
      return `  ${leak.table}: ${leak.count}\n${rows}${more}`;
    })
    .join('\n');
}

export class TestDataLeak extends Error {
  readonly isTestDataLeak = true;
}
