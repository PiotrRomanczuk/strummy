/**
 * `audit_log` is partitioned by month. Without a partition for the month its
 * rows fall into `audit_log_default`; nothing is lost, but they have to be
 * moved later. The database function creates what is missing up to
 * `AUDIT_PARTITION_MONTHS_AHEAD` months on and is a no-op on every other day
 * (supabase/migrations/20261216220000_audit_log_partitions_2027.sql).
 */

import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';

/** Half a year of failed runs before a row reaches the default partition. */
export const AUDIT_PARTITION_MONTHS_AHEAD = 6;

/**
 * Admin client: a system job without a user; only service_role may execute the
 * function. Throws on failure, so the dispatcher reports the job as failed.
 */
export async function ensureAuditPartitions(): Promise<{ monthsAhead: number }> {
  const { error } = await createAdminClient().rpc('ensure_audit_partitions', {
    months_ahead: AUDIT_PARTITION_MONTHS_AHEAD,
  });
  if (error) throw new Error(`ensure_audit_partitions failed: ${error.message}`);
  return { monthsAhead: AUDIT_PARTITION_MONTHS_AHEAD };
}
