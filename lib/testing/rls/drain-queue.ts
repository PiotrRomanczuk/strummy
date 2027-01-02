import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { processQueuedNotifications } from '@/lib/services/notification-queue-processor';

const LEASE = 'rls-queue-drain';
/** A run killed while it holds the lease blocks the others for at most this long. */
const LEASE_SECONDS = 10;
/** Longer than that lasts, shorter than a test may take (30 s), so the reason is shown. */
const TRIES = 150;

/**
 * Runs `work` while no other database suite takes rows out of the notification queue.
 *
 * A claim (claim_pending_notifications) hands out the first rows of everybody, by
 * priority and then `scheduled_for`. A suite that moves its rows to the very front and
 * claims as many as they are gets its own, unless another suite does the same between
 * the two steps: then each sends the other's. The lease is kept in the database
 * (try_acquire_job_lease), so it also counts between two runs on a shared one.
 */
export async function withQueueLease<T>(
  service: SupabaseClient,
  work: () => Promise<T>
): Promise<T> {
  const lease = { p_name: LEASE, p_holder: randomUUID() };
  const acquire = async (): Promise<boolean> => {
    const { data, error } = await service.rpc('try_acquire_job_lease', {
      ...lease,
      p_ttl_seconds: LEASE_SECONDS,
    });
    if (error) throw new Error(`lease of the queue: ${error.message}`);
    return data === true;
  };
  for (let tries = 1; !(await acquire()); tries++) {
    if (tries === TRIES) throw new Error('another database suite does not let go of the queue');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  try {
    return await work();
  } finally {
    await service.rpc('release_job_lease', lease);
  }
}

/**
 * Hands out what waits in the notification queue for `rows`, and nobody else's:
 * `{ recipient_profile_id }`, `{ entity_id }` or `{ id }`. Says what the drain did.
 *
 * A row does not have to be due. To keep it from every other drain until this call,
 * queue it for a day far ahead.
 */
export function drainQueue(
  service: SupabaseClient,
  rows: Record<string, string>
): Promise<{ processed: number; failed: number }> {
  return withQueueLease(service, async () => {
    const { data, error } = await service
      .from('notification_queue')
      .update({ priority: 2_147_483_647, scheduled_for: new Date(0).toISOString() })
      .match({ ...rows, status: 'pending' })
      .is('claimed_at', null)
      .select('id');
    if (error) throw new Error(`queue of ${JSON.stringify(rows)}: ${error.message}`);
    return data.length > 0 ? processQueuedNotifications(data.length) : { processed: 0, failed: 0 };
  });
}
