/**
 * Notification queue drain — one at a time, whoever triggers it.
 *
 * Two triggers drain the same queue: the daily Vercel dispatcher (Hobby starts
 * it at any minute of 06:xx) and the uwh timer every 10 minutes
 * (`scripts/ops/notification-queue/`). `get_pending_notifications` locks its
 * rows only for its own statement, so two drains at once could read the same
 * `pending` row and send the mail twice; the retry pass has the same race on
 * failed `notification_log` rows.
 *
 * So a drain runs only while it holds the database lease `notification-queue-drain`
 * (`public.try_acquire_job_lease`, migration 20261208090600). A second caller
 * gets `skipped: true` and sends nothing; the next trigger picks up whatever is
 * left. The lease outlives any run (`DRAIN_LEASE_TTL_SECONDS` > the routes'
 * `maxDuration` of 60 s), so it cannot expire under a live drain, and a run that
 * dies without releasing blocks the next one for at most that long.
 *
 * Fail-closed: if the lease cannot be read, nothing is sent and the call throws
 * — the route reports `success: false` and the timer alarms.
 */

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { queueBillingNotices } from '@/lib/notifications/billing-notices';
import { logError, logInfo } from '@/lib/notifications/notification-logger';
import {
  processQueuedNotifications,
  retryFailedNotifications,
} from '@/lib/services/notification-queue-processor';

export const DRAIN_LEASE_NAME = 'notification-queue-drain';
export const DRAIN_LEASE_TTL_SECONDS = 600;

export interface DrainResult {
  /** True when another drain held the lease and this call sent nothing. */
  skipped: boolean;
  queue: { processed: number; failed: number };
  retry: { retried: number; failed: number; deadLettered: number };
}

const NOTHING_DONE: Omit<DrainResult, 'skipped'> = {
  queue: { processed: 0, failed: 0 },
  retry: { retried: 0, failed: 0, deadLettered: 0 },
};

type AdminClient = ReturnType<typeof createAdminClient>;

async function acquireLease(supabase: AdminClient, holder: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('try_acquire_job_lease', {
    p_name: DRAIN_LEASE_NAME,
    p_holder: holder,
    p_ttl_seconds: DRAIN_LEASE_TTL_SECONDS,
  });
  if (error) throw new Error(`queue drain lease could not be acquired: ${error.message}`);
  return data === true;
}

async function releaseLease(supabase: AdminClient, holder: string): Promise<void> {
  const { error } = await supabase.rpc('release_job_lease', {
    p_name: DRAIN_LEASE_NAME,
    p_holder: holder,
  });
  // Not fatal: the lease expires on its own after DRAIN_LEASE_TTL_SECONDS.
  if (error) logError('Failed to release the queue drain lease', new Error(error.message));
}

/** Billing notices join the queue first. If that fails, the rest of the mail still goes out. */
async function addBillingNotices(supabase: AdminClient): Promise<void> {
  try {
    await queueBillingNotices(supabase);
  } catch (error) {
    logError(
      'Failed to queue billing notices',
      error instanceof Error ? error : new Error(String(error))
    );
  }
}

/**
 * Send due queue rows, then retry failed ones — only if no other drain is
 * running. Every caller of the queue processor goes through here. A queue that
 * cannot be read does not stop the retries; the drain throws after them.
 */
export async function drainNotificationQueue(
  batchSize: number = 100,
  client?: AdminClient
): Promise<DrainResult> {
  const supabase = client ?? createAdminClient();
  const holder = crypto.randomUUID();

  if (!(await acquireLease(supabase, holder))) {
    logInfo('Queue drain skipped — another drain holds the lease');
    return { skipped: true, ...NOTHING_DONE };
  }

  try {
    await addBillingNotices(supabase);
    let queueError: unknown;
    const queue = await processQueuedNotifications(batchSize).catch((error: unknown) => {
      queueError = error;
      return null;
    });
    const retry = await retryFailedNotifications();
    if (!queue) throw queueError;
    return { skipped: false, queue, retry };
  } finally {
    await releaseLease(supabase, holder);
  }
}
