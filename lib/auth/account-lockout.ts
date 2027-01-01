import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';

/**
 * The lock after wrong passwords: {@link MAX_FAILED_ATTEMPTS} of them within
 * {@link LOCKOUT_DURATION_MS} close one address to one place (`address:ip`), and
 * the same person signs in from anywhere else as usual. Each wrong password is
 * a row in `auth_rate_limits`, whose cleanup keeps rows longer than the window.
 * The admin's side is `account-lockout-admin.ts`.
 *
 * `profiles.failed_login_attempts` and `locked_until` held the lock until
 * 2027-01-01; nothing reads or writes them any more.
 */
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30 * 60 * 1000; // 30 minutes
/** `auth_rate_limits.operation` of a wrong password. */
export const FAILED_SIGN_IN = 'loginFailure';

const log = createLogger('auth:lockout');

interface LockoutStatus {
  locked: boolean;
  retryAfterMs?: number;
}

/** Where the window begins: a wrong password before it no longer counts. */
export const lockWindowStart = () => new Date(Date.now() - LOCKOUT_DURATION_MS).toISOString();

/**
 * When the lock ends (ms), or null when there is none. `failures`: the times of
 * the wrong passwords inside the window, newest first. The lock ends when the
 * fifth newest leaves the window.
 */
export function lockedUntil(failures: string[]): number | null {
  const deciding = failures[MAX_FAILED_ATTEMPTS - 1];
  return deciding ? Date.parse(deciding) + LOCKOUT_DURATION_MS : null;
}

/** An unreadable counter locks nobody: the rate limit before it refuses when the database is down. */
export async function checkAccountLockout(identifier: string): Promise<LockoutStatus> {
  const { data, error } = await createAdminClient()
    .from('auth_rate_limits')
    .select('attempted_at')
    .eq('identifier', identifier)
    .eq('operation', FAILED_SIGN_IN)
    .gt('attempted_at', lockWindowStart())
    .order('attempted_at', { ascending: false })
    .limit(MAX_FAILED_ATTEMPTS);
  if (error) {
    log.error('Could not read the failed sign-ins', error);
    return { locked: false };
  }

  const until = lockedUntil(data.map((row) => row.attempted_at));
  const retryAfterMs = until === null ? 0 : until - Date.now();
  return retryAfterMs > 0 ? { locked: true, retryAfterMs } : { locked: false };
}

/** Counts one wrong password. A row each, so those of the same moment all count. */
export async function recordFailedAttempt(identifier: string): Promise<void> {
  // No `attempted_at`: the database's clock.
  const { error } = await createAdminClient()
    .from('auth_rate_limits')
    .insert({ identifier, operation: FAILED_SIGN_IN });
  if (error) log.error('Could not count a failed sign-in', error);
}

/** The right password: this place starts from zero, other places keep their count. */
export async function resetFailedAttempts(identifier: string): Promise<void> {
  const { error } = await createAdminClient()
    .from('auth_rate_limits')
    .delete()
    .eq('identifier', identifier)
    .eq('operation', FAILED_SIGN_IN);
  if (error) log.error('Could not clear the failed sign-ins', error);
}
