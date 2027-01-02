import { adminClient } from './seed-ids';

/**
 * The lock after five wrong passwords counts rows in `auth_rate_limits`, one
 * per wrong password, by address and place (lib/auth/account-lockout.ts).
 */
const OPERATION = 'loginFailure';
const ofAddress = (email: string) =>
  `${email.toLowerCase().replace(/[\\%_]/g, (character) => `\\${character}`)}:%`;

/** Wrong passwords counted for this address, whatever the place. */
export async function countFailedSignIns(email: string): Promise<number> {
  const { count, error } = await adminClient()
    .from('auth_rate_limits')
    .select('id', { count: 'exact', head: true })
    .eq('operation', OPERATION)
    .like('identifier', ofAddress(email));
  if (error) throw error;
  return count ?? 0;
}

/** Locks the address for a place nobody signs in from, so the person's own sign-in keeps working. */
export async function lockElsewhere(email: string): Promise<void> {
  const identifier = `${email.toLowerCase()}:192.0.2.1`;
  const rows = Array.from({ length: 5 }, () => ({ identifier, operation: OPERATION }));
  const { error } = await adminClient().from('auth_rate_limits').insert(rows);
  if (error) throw error;
}

/** Forgets the wrong passwords of this address in every place. */
export async function clearFailedSignIns(email: string): Promise<void> {
  const { error } = await adminClient()
    .from('auth_rate_limits')
    .delete()
    .eq('operation', OPERATION)
    .like('identifier', ofAddress(email));
  if (error) throw error;
}
