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
 * True when `profileId` is the only active admin the caller can see. A failed
 * read answers false: the database still refuses the change itself.
 */
export async function isOnlyActiveAdmin(
  db: SupabaseClient<Database>,
  profileId: string
): Promise<boolean> {
  const { data, error } = await db
    .from('profiles')
    .select('id')
    .eq('is_admin', true)
    .eq('is_active', true)
    .is('deleted_at', null)
    .not('user_id', 'is', null)
    .limit(2);
  if (error) {
    log.error('Could not count the active admins', error);
    return false;
  }
  return data.length === 1 && data[0].id === profileId;
}
