/**
 * The one rule for a cron job's answer: anything left undone is not a success.
 * `lib/cron/run-job.ts` reads `success: false` and records the run as failed;
 * the `error` text is stored with it, so it carries counts, never database
 * messages. A deliberate skip is not a problem and stays out of the list.
 */

export type JobOutcome = { success: true } | { success: false; error: string };

export function jobOutcome(problems: string[]): JobOutcome {
  return problems.length === 0
    ? { success: true }
    : { success: false, error: problems.join('; ') };
}

/** A job that handled `total` items one by one and could not finish `failed` of them. */
export function batchOutcome(failed: number, total: number, what: string): JobOutcome {
  return jobOutcome(failed === 0 ? [] : [`${failed} of ${total} ${what}`]);
}
