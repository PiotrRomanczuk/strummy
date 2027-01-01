import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { DEMO_STUDENT_EMAIL, DEMO_TEACHER_EMAIL } from '@/lib/demo/demo-accounts.constants';

/**
 * The lock after wrong passwords: {@link MAX_FAILED_ATTEMPTS} of them within
 * {@link LOCKOUT_DURATION_MS} close one address to one place (`address:ip`), and
 * the same person signs in from anywhere else as usual. Somebody who changes
 * places meets the second limit: {@link MAX_FAILED_ATTEMPTS_PER_ACCOUNT} within
 * the same time, from all places together, close the address everywhere. It is
 * the higher one, because it also keeps out the person whose account it is; the
 * mailed reset link lets them in meanwhile. The public demo has the first limit
 * only ({@link SHARED_ADDRESSES}). Each wrong password is a row in
 * `auth_rate_limits`, whose cleanup keeps rows longer than the window. The
 * admin's side is `account-lockout-admin.ts`.
 *
 * `profiles.failed_login_attempts` and `locked_until` held the lock until
 * 2027-01-01; nothing reads or writes them any more.
 */
export const MAX_FAILED_ATTEMPTS = 5;
/** From all places together. */
export const MAX_FAILED_ATTEMPTS_PER_ACCOUNT = 20;
export const LOCKOUT_DURATION_MS = 30 * 60 * 1000; // 30 minutes
/** `auth_rate_limits.operation` of a wrong password. */
export const FAILED_SIGN_IN = 'loginFailure';

/** Everybody signs in with these and their password is public: one visitor must not close them for the rest. */
const SHARED_ADDRESSES = new Set([DEMO_TEACHER_EMAIL, DEMO_STUDENT_EMAIL]);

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
 * one that reached the limit, counted from the newest, leaves the window.
 */
export function lockedUntil(failures: string[], limit = MAX_FAILED_ATTEMPTS): number | null {
  const deciding = failures[limit - 1];
  return deciding ? Date.parse(deciding) + LOCKOUT_DURATION_MS : null;
}

/** The address of an `address:ip`; an address holds no colon, an IPv6 place does. */
export const addressOf = (identifier: string) => identifier.slice(0, identifier.indexOf(':'));

/** When the lock of a whole address ends; `failures` as above, from all places. */
export function addressLockedUntil(address: string, failures: string[]): number | null {
  if (SHARED_ADDRESSES.has(address)) return null;
  return lockedUntil(failures, MAX_FAILED_ATTEMPTS_PER_ACCOUNT);
}

const literal = (text: string) => text.replace(/[\\%_]/g, (character) => `\\${character}`);

/** `like` pattern for the identifiers of one normalized address, whatever the place. */
export const everyPlaceOf = (address: string) => `${literal(address)}:%`;

/** An unreadable counter locks nobody: the rate limit before it refuses when the database is down. */
export async function checkAccountLockout(identifier: string): Promise<LockoutStatus> {
  const address = addressOf(identifier);
  // A shared address is read for this place alone: others' rows could crowd it out.
  const counted = SHARED_ADDRESSES.has(address) ? literal(identifier) : everyPlaceOf(address);
  const { data, error } = await createAdminClient()
    .from('auth_rate_limits')
    .select('identifier, attempted_at')
    .like('identifier', counted)
    .eq('operation', FAILED_SIGN_IN)
    .gt('attempted_at', lockWindowStart())
    .order('attempted_at', { ascending: false })
    // Enough for both: this many close every place, this one included.
    .limit(MAX_FAILED_ATTEMPTS_PER_ACCOUNT);
  if (error) {
    log.error('Could not read the failed sign-ins', error);
    return { locked: false };
  }

  const here = data.filter((row) => row.identifier === identifier);
  const until = Math.max(
    lockedUntil(here.map((row) => row.attempted_at)) ?? 0,
    addressLockedUntil(
      address,
      data.map((row) => row.attempted_at)
    ) ?? 0
  );
  const retryAfterMs = until - Date.now();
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
