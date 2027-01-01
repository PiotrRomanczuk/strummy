/**
 * One dispatcher job: run it, classify the outcome, record it in `cron_runs`.
 *
 * Cron routes answer 200 with `{ success: false }` for known failures (no paging
 * on known-degraded states), so a thrown exception is not the only way a job
 * fails — `reportedFailure` reads the body too. `{ skipped: true }` is a
 * deliberate no-op, not a failure.
 *
 * Recording is best-effort: if the history row cannot be written the job still
 * runs and its result still reaches the dispatcher's response.
 */

import 'server-only';

import { createLogger } from '@/lib/logger';
import { beginCronRun, finishCronRun } from './cron-runs';

const log = createLogger('cron:dispatcher');

export type JobResult = {
  name: string;
  status: 'success' | 'error';
  durationMs: number;
  error?: string;
};

export type Job = { name: string; fn: () => Promise<unknown> };

export interface RunContext {
  /** id of the dispatcher's own `cron_runs` row, or null when it was not recorded. */
  parentRunId: string | null;
  windowKey: string;
}

/**
 * Many cron routes return 200-with-an-error-payload rather than 500, so the
 * dispatcher reads `{ success: false }` from the JSON body, not the status.
 * `skipped: true` is a deliberate no-op, not a failure.
 */
export function reportedFailure(result: unknown): string | null {
  if (typeof result !== 'object' || result === null) return null;
  const body = result as { success?: unknown; error?: unknown; skipped?: unknown };
  if (body.success !== false) return null;
  if (body.skipped === true) return null;
  return typeof body.error === 'string' ? body.error : 'job reported success: false';
}

async function openHistory(name: string, ctx: RunContext): Promise<string | null> {
  if (!ctx.parentRunId) return null;
  try {
    const run = await beginCronRun({
      job: name,
      windowKey: ctx.windowKey,
      parentRunId: ctx.parentRunId,
    });
    return run.runId;
  } catch (error) {
    log.error('job history row could not be opened', error, { job: name });
    return null;
  }
}

async function execute(job: Job): Promise<{ result?: unknown; failure: string | null }> {
  try {
    const result = await job.fn();
    const failure = reportedFailure(result);
    if (failure) log.error('job reported failure', undefined, { job: job.name, reason: failure });
    return { result, failure };
  } catch (error) {
    log.error('job failed', error, { job: job.name });
    return { failure: error instanceof Error ? error.message : String(error) };
  }
}

export type DispatcherRun =
  { skipped: true } | { skipped: false; runId: string | null; startedAt: number };

/**
 * Take the dispatcher's lock for this run. Another run in progress → `skipped`.
 * If the history table itself is unreachable the run goes ahead unrecorded
 * (fail open): the jobs matter more than their history, and each job that must
 * not repeat guards itself.
 */
export async function beginDispatcherRun(windowKey: string): Promise<DispatcherRun> {
  try {
    const run = await beginCronRun({ job: 'dispatcher', windowKey });
    if (!run.acquired) return { skipped: true };
    return { skipped: false, runId: run.runId, startedAt: run.startedAt };
  } catch (error) {
    log.error('dispatcher lock unavailable, running unrecorded', error);
    return { skipped: false, runId: null, startedAt: Date.now() };
  }
}

export async function runJob(job: Job, ctx: RunContext): Promise<JobResult> {
  const start = Date.now();
  const historyId = await openHistory(job.name, ctx);
  const { result, failure } = await execute(job);
  const durationMs = Date.now() - start;

  if (historyId) {
    await finishCronRun({
      runId: historyId,
      status: failure ? 'error' : 'success',
      startedAt: start,
      result,
      error: failure ?? undefined,
    });
  }

  return failure
    ? { name: job.name, status: 'error', durationMs, error: failure }
    : { name: job.name, status: 'success', durationMs };
}

/** Fold `Promise.allSettled` of the producers and the queue job into one list. */
export function settledResults(
  settled: PromiseSettledResult<JobResult>[],
  queueResult: JobResult
): JobResult[] {
  return settled
    .map((s) =>
      s.status === 'fulfilled'
        ? s.value
        : { name: 'unknown', status: 'error' as const, durationMs: 0, error: String(s.reason) }
    )
    .concat(queueResult);
}

export function countResults(results: JobResult[]): { succeeded: number; failed: number } {
  const failed = results.filter((r) => r.status === 'error').length;
  return { succeeded: results.length - failed, failed };
}

/** Close the dispatcher's own row; `null` results = the fan-out itself failed. */
export async function finishDispatcherRun(
  run: DispatcherRun,
  results: JobResult[] | null
): Promise<void> {
  if (run.skipped || !run.runId) return;
  if (!results) {
    await finishCronRun({
      runId: run.runId,
      status: 'error',
      startedAt: run.startedAt,
      error: 'fan-out failed',
    });
    return;
  }
  const { succeeded, failed } = countResults(results);
  await finishCronRun({
    runId: run.runId,
    status: failed === 0 ? 'success' : 'error',
    startedAt: run.startedAt,
    result: { total: results.length, succeeded, failed },
    error:
      failed === 0
        ? undefined
        : results
            .filter((r) => r.error)
            .map((r) => r.name)
            .join(', '),
  });
}
