import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  addressLockedUntil,
  addressOf,
  everyPlaceOf,
  FAILED_SIGN_IN,
  lockedUntil,
  lockWindowStart,
} from '@/lib/auth/account-lockout';
import { normalizeEmail } from '@/lib/services/profile-email-lookup';

/**
 * The locks of `account-lockout.ts` as an admin sees them: by address, whatever
 * the place. Both functions use the service role and check NOBODY; the caller
 * (`app/actions/admin/lockout.ts`) has established that an admin is asking.
 */

/** The newest rows read, also the most PostgREST returns at once. */
const MAX_ROWS = 1000;

export interface AddressLock {
  /** Wrong passwords in the places that are locked; in all places when the whole address is. */
  failures: number;
  /** ISO time at which the last of those locks ends. */
  lockedUntil: string;
}

type Failure = { identifier: string; attempted_at: string };
type DbError = { message: string };

/** `rows`: newest first. */
export function locksByAddress(rows: Failure[]): Map<string, AddressLock> {
  const places = new Map<string, string[]>();
  const addresses = new Map<string, string[]>();
  for (const { identifier, attempted_at } of rows) {
    places.set(identifier, [...(places.get(identifier) ?? []), attempted_at]);
    const address = addressOf(identifier);
    addresses.set(address, [...(addresses.get(address) ?? []), attempted_at]);
  }

  const locks = new Map<string, AddressLock>();
  for (const [identifier, failures] of places) {
    const until = lockedUntil(failures);
    if (until === null) continue;
    const address = addressOf(identifier);
    const other = locks.get(address);
    const latest = Math.max(until, other ? Date.parse(other.lockedUntil) : 0);
    locks.set(address, {
      failures: failures.length + (other?.failures ?? 0),
      lockedUntil: new Date(latest).toISOString(),
    });
  }
  for (const [address, failures] of addresses) {
    const until = addressLockedUntil(address, failures);
    if (until === null) continue;
    const inOnePlace = Date.parse(locks.get(address)?.lockedUntil ?? '') || 0;
    locks.set(address, {
      failures: failures.length,
      lockedUntil: new Date(Math.max(until, inOnePlace)).toISOString(),
    });
  }
  return locks;
}

/** Every address locked somewhere right now, also one that has no account. */
export async function readAddressLocks(): Promise<
  { locks: Map<string, AddressLock>; error: null } | { locks: null; error: DbError }
> {
  const { data, error } = await createAdminClient()
    .from('auth_rate_limits')
    .select('identifier, attempted_at')
    .eq('operation', FAILED_SIGN_IN)
    .gt('attempted_at', lockWindowStart())
    .order('attempted_at', { ascending: false })
    .limit(MAX_ROWS);
  return error ? { locks: null, error } : { locks: locksByAddress(data), error: null };
}

/** Forgets the wrong passwords of one address in every place; says how many there were. */
export async function clearAddressLocks(
  email: string
): Promise<{ cleared: number; error: DbError | null }> {
  const { data, error } = await createAdminClient()
    .from('auth_rate_limits')
    .delete()
    .eq('operation', FAILED_SIGN_IN)
    .like('identifier', everyPlaceOf(normalizeEmail(email)))
    .select('id');
  return { cleared: data?.length ?? 0, error };
}
