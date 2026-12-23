import type { SupabaseClient } from '@supabase/supabase-js';

import { PG_LAST_ACTIVE_ADMIN } from '@/lib/api/pg-error-codes';
import { createLogger } from '@/lib/logger';
import type { Database } from '@/types/database.types';

/**
 * The system keeps at least one active admin (OpenProject #4086). The database
 * is the arbiter: trigger function keep_an_active_admin refuses, with
 * PG_LAST_ACTIVE_ADMIN, any change after which no active admin is left. The
 * check here only answers the common case early, with the same text.
 */
export const LAST_ACTIVE_ADMIN =
  'At least one active admin must remain. Make another person an admin first';

const log = createLogger('last-active-admin');

/** Whether a database error is the last-admin refusal. */
export function isLastActiveAdminError(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === PG_LAST_ACTIVE_ADMIN;
}

/** Whether a profile change takes the admin role away or deactivates the person. */
export function removesAdmin(change: { isAdmin?: boolean; isActive?: boolean }): boolean {
  return change.isAdmin === false || change.isActive === false;
}

/**
 * True when `profileId` is the only active admin, by the database's own
 * definition (RPC is_last_active_admin: also an account that is banned or
 * deleted does not count). `db` must be an admin's session or the admin client;
 * anyone else is refused. A failed call answers false: the database still
 * refuses the change itself.
 */
export async function isOnlyActiveAdmin(
  db: SupabaseClient<Database>,
  profileId: string
): Promise<boolean> {
  const { data, error } = await db.rpc('is_last_active_admin', { p_profile_id: profileId });
  if (error) {
    log.error('Could not check whether this is the last active admin', error);
    return false;
  }
  return data === true;
}
