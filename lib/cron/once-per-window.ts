/**
 * Run a mail-sending job at most once per window (a UTC day or ISO week).
 *
 * The key lives in the database (`cron_runs`, job `mail:<name>` + window_key),
 * not in memory: a rerun of the dispatcher, a direct call of the job's route
 * or a second serverless instance sees the same rows. Order matters — take the
 * job's lock first, then look for a successful run in the window, so two runs
 * started together cannot both pass the check.
 *
 * A failed send is recorded as `error`, so a rerun of the same window tries
 * again. When the history table cannot be reached the job is sent anyway
 * (fail open): a missed owner mail is worse than a duplicate one.
 */

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { beginCronRun, finishCronRun } from '@/lib/cron/cron-runs';

const log = createLogger('cron:once-per-window');

type AdminClient = ReturnType<typeof createAdminClient>;

export type OncePerWindowOutcome<T> =
  { skipped: false; result: T } | { skipped: true; reason: 'already_sent' | 'in_progress' };

export interface OncePerWindowInput<T> {
  /** Job name without prefix, e.g. `daily-report`. */
  name: string;
  windowKey: string;
  send: () => Promise<T>;
  /** Whether the send counts as done for this window. */
  isSent: (result: T) => boolean;
}

/** The ISO week a run belongs to, e.g. `2026-W50`. */
export function isoWeekWindowKey(now: Date = new Date()): string {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

async function alreadySent(client: AdminClient, job: string, windowKey: string) {
  const { data, error } = await client
    .from('cron_runs')
    .select('id')
    .eq('job', job)
    .eq('window_key', windowKey)
    .eq('status', 'success')
    .limit(1);
  if (error) throw new Error(`cron_runs: window of ${job} could not be read: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Flatten an outcome into the job-result shape `run-job` inspects (`success`, `skipped`). */
export function outcomeToJobResult<T>(
  outcome: OncePerWindowOutcome<T>
): T | { success: true; skipped: true; reason: string } {
  return outcome.skipped
    ? { success: true, skipped: true, reason: outcome.reason }
    : outcome.result;
}

export async function runOncePerWindow<T>(
  input: OncePerWindowInput<T>,
  client: AdminClient = createAdminClient()
): Promise<OncePerWindowOutcome<T>> {
  const job = `mail:${input.name}`;
  let run: Awaited<ReturnType<typeof beginCronRun>> | null = null;
  try {
    run = await beginCronRun({ job, windowKey: input.windowKey }, client);
    if (!run.acquired) return { skipped: true, reason: 'in_progress' };
    if (await alreadySent(client, job, input.windowKey)) {
      await finishCronRun(
        { runId: run.runId, status: 'skipped', startedAt: run.startedAt },
        client
      );
      return { skipped: true, reason: 'already_sent' };
    }
  } catch (error) {
    log.error('mail history unavailable; sending without the once-per-window guard', error, {
      job,
    });
    return sendFailOpen(input, run, client);
  }

  try {
    const result = await input.send();
    const status = input.isSent(result) ? 'success' : 'error';
    await finishCronRun({ runId: run.runId, status, startedAt: run.startedAt, result }, client);
    return { skipped: false, result };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'send failed';
    await finishCronRun(
      { runId: run.runId, status: 'error', startedAt: run.startedAt, error: message },
      client
    );
    throw error;
  }
}

/** History unreadable: send anyway, and close the lock row if we already hold one. */
async function sendFailOpen<T>(
  input: OncePerWindowInput<T>,
  run: Awaited<ReturnType<typeof beginCronRun>> | null,
  client: AdminClient
): Promise<OncePerWindowOutcome<T>> {
  const held = run?.acquired ? run : null;
  try {
    const result = await input.send();
    if (held) {
      const status = input.isSent(result) ? 'success' : 'error';
      await finishCronRun({ runId: held.runId, status, startedAt: held.startedAt, result }, client);
    }
    return { skipped: false, result };
  } catch (error) {
    if (held) {
      const message = error instanceof Error ? error.message : 'send failed';
      await finishCronRun(
        { runId: held.runId, status: 'error', startedAt: held.startedAt, error: message },
        client
      );
    }
    throw error;
  }
}
