import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';
import type { TablesUpdate } from '@/types/database.types';

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30 * 60 * 1000; // 30 minutes

interface LockoutStatus {
  locked: boolean;
  retryAfterMs?: number;
}

export async function checkAccountLockout(email: string): Promise<LockoutStatus> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from('profiles')
    .select('locked_until')
    .eq('email', email.toLowerCase())
    .single();

  if (error || !data) {
    return { locked: false };
  }

  if (data.locked_until) {
    const lockedUntil = new Date(data.locked_until).getTime();
    const now = Date.now();

    if (lockedUntil > now) {
      return { locked: true, retryAfterMs: lockedUntil - now };
    }

    // Lock expired, reset
    await resetFailedAttempts(email);
  }

  return { locked: false };
}

type AdminClient = ReturnType<typeof createAdminClient>;

/** Returns false when another attempt was counted in between, and this one still has to be. */
async function countOneFailure(supabase: AdminClient, address: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('profiles')
    .select('failed_login_attempts, locked_until')
    .eq('email', address)
    .single();
  if (error || !data) return true;
  if (data.locked_until && new Date(data.locked_until).getTime() > Date.now()) return true;

  const seen = data.failed_login_attempts;
  const attempts = (seen ?? 0) + 1;
  const updates: TablesUpdate<'profiles'> = { failed_login_attempts: attempts };
  if (attempts >= MAX_FAILED_ATTEMPTS) {
    updates.locked_until = new Date(Date.now() + LOCKOUT_DURATION_MS).toISOString();
  }

  // Only against the count this one was based on.
  const write = supabase.from('profiles').update(updates).eq('email', address);
  const { data: written, error: writeError } = await (
    seen === null
      ? write.is('failed_login_attempts', null)
      : write.eq('failed_login_attempts', seen)
  ).select('id');
  if (writeError) {
    logger.error('[Auth] Could not count a failed sign-in', writeError);
    return true;
  }
  if (written.length === 0) return false;
  if (updates.locked_until) {
    // No address in the logs (backend rule 25): auth_events keeps who tried.
    logger.warn('[Auth] Account locked after too many failed attempts', { attempts });
  }
  return true;
}

/**
 * Counts one refused password and locks the account at the
 * {@link MAX_FAILED_ATTEMPTS}th. Every refusal counts once, also when several
 * arrive at the same moment.
 */
export async function incrementFailedAttempts(email: string): Promise<void> {
  const supabase = createAdminClient();
  const address = email.toLowerCase();
  // A round is lost only to an attempt that was counted, so the lock ends the rounds.
  for (let round = 0; round <= MAX_FAILED_ATTEMPTS; round++) {
    if (await countOneFailure(supabase, address)) return;
  }
}

export async function resetFailedAttempts(email: string): Promise<void> {
  const supabase = createAdminClient();

  await supabase
    .from('profiles')
    .update({ failed_login_attempts: 0, locked_until: null })
    .eq('email', email.toLowerCase());
}
