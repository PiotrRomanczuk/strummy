/**
 * Cron run history and lock — `public.cron_runs` (migration 20261207220000).
 *
 * `beginCronRun` inserts a `running` row. The partial unique index
 * `uq_cron_runs_one_running_per_job` allows one such row per job, so a second
 * caller of the same job gets `acquired: false` while the first is running —
 * that is the lock. A run killed mid-way (Vercel `maxDuration`) leaves its row
 * `running`; rows older than `staleAfterSeconds` are marked `abandoned` first,
 * so the lock frees itself.
 *
 * `finishCronRun` records the outcome. Only counters (numbers, booleans) of a
 * job's result are kept: job results may carry rows or addresses, the history
 * must not.
 */

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import type { Json } from '@/types/database.types';

const log = createLogger('cron:runs');

/** Postgres unique_violation: another `running` row holds the lock. */
const UNIQUE_VIOLATION = '23505';

export type CronRunStatus = 'success' | 'error' | 'skipped';

export interface BeginCronRunInput {
  job: string;
  windowKey: string;
  parentRunId?: string | null;
  staleAfterSeconds?: number;
}

export type BeginCronRunResult =
  | { acquired: true; runId: string; startedAt: number }
  | { acquired: false; runId: null; startedAt: number };

type AdminClient = ReturnType<typeof createAdminClient>;

/** The UTC day a run belongs to, e.g. `2026-12-07`. */
export function dailyWindowKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Keep only the counters of a job's result: numbers and booleans, two levels deep. */
export function summarizeResult(result: unknown, depth = 0): Record<string, unknown> | null {
  if (typeof result !== 'object' || result === null || Array.isArray(result)) return null;
  const summary: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(result as Record<string, unknown>)) {
    if (typeof value === 'number' || typeof value === 'boolean') summary[key] = value;
    else if (depth === 0) {
      const nested = summarizeResult(value, 1);
      if (nested && Object.keys(nested).length > 0) summary[key] = nested;
    }
  }
  return summary;
}

async function abandonStaleRuns(client: AdminClient, job: string, staleAfterSeconds: number) {
  const cutoff = new Date(Date.now() - staleAfterSeconds * 1000).toISOString();
  const { error } = await client
    .from('cron_runs')
    .update({ status: 'abandoned', finished_at: new Date().toISOString() })
    .eq('job', job)
    .eq('status', 'running')
    .lt('started_at', cutoff);
  if (error)
    throw new Error(`cron_runs: stale runs of ${job} could not be released: ${error.message}`);
}

/**
 * Take the lock of `job` and open its history row. Throws when the table
 * cannot be read or written; the caller decides whether to fail open or closed.
 */
export async function beginCronRun(
  input: BeginCronRunInput,
  client: AdminClient = createAdminClient()
): Promise<BeginCronRunResult> {
  const startedAt = Date.now();
  await abandonStaleRuns(client, input.job, input.staleAfterSeconds ?? 300);

  const { data, error } = await client
    .from('cron_runs')
    .insert({
      job: input.job,
      window_key: input.windowKey,
      parent_run_id: input.parentRunId ?? null,
    })
    .select('id')
    .single();

  if (error?.code === UNIQUE_VIOLATION) return { acquired: false, runId: null, startedAt };
  if (error || !data) {
    throw new Error(
      `cron_runs: run of ${input.job} could not start: ${error?.message ?? 'no row'}`
    );
  }
  return { acquired: true, runId: data.id, startedAt };
}

export interface FinishCronRunInput {
  runId: string;
  status: CronRunStatus;
  startedAt: number;
  result?: unknown;
  error?: string;
}

/** Close a history row. Never throws: a lost history row must not fail the job. */
export async function finishCronRun(
  input: FinishCronRunInput,
  client: AdminClient = createAdminClient()
): Promise<void> {
  const { error } = await client
    .from('cron_runs')
    .update({
      status: input.status,
      finished_at: new Date().toISOString(),
      duration_ms: Date.now() - input.startedAt,
      result: summarizeResult(input.result) as Json | null,
      error: input.error ?? null,
    })
    .eq('id', input.runId);
  if (error) {
    log.error('cron run could not be closed', undefined, {
      runId: input.runId,
      code: error.code,
      message: error.message,
    });
  }
}

/**
 * When the last successful run of `job` before `before` started, null when the
 * history has none. A history that cannot be read is logged and answers null too:
 * the job then works as if it had missed no run.
 */
export async function lastSuccessfulRun(
  job: string,
  before: Date,
  client: AdminClient = createAdminClient()
): Promise<Date | null> {
  const { data, error } = await client
    .from('cron_runs')
    .select('started_at')
    .eq('job', job)
    .eq('status', 'success')
    .lt('started_at', before.toISOString())
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    log.error('last successful run could not be read', undefined, {
      job,
      code: error.code,
      message: error.message,
    });
    return null;
  }
  return data ? new Date(data.started_at) : null;
}
