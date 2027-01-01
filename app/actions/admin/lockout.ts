'use server';

import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { clearAddressLocks, readAddressLocks } from '@/lib/auth/account-lockout-admin';
import { runAction } from '@/lib/auth/action-auth';
import { normalizeEmail } from '@/lib/services/profile-email-lookup';
import { createLogger } from '@/lib/logger';

/**
 * Admin lockout visibility (spec 06.6). Enforcement lives in
 * `lib/auth/account-lockout.ts`, which locks an address for one place, or everywhere; this
 * shows an admin whose account is locked anywhere and opens it everywhere.
 *
 * `runAction` has checked that the caller is an admin before the admin client
 * is used. No session may read the counters (`auth_rate_limits`), and RLS hides
 * the demo accounts from an admin, so nothing here works on the own session.
 */

const log = createLogger('admin:lockout');

export interface LockedAccount {
  id: string;
  // Nullable to match profiles.email, which shadow rows leave unset.
  email: string | null;
  fullName: string | null;
  failedLoginAttempts: number;
  lockedUntil: string;
}

type LockedAccountsResult = { success: boolean; accounts?: LockedAccount[]; error?: string };
type UnlockResult = { success: boolean; error?: string };

const denied = (error: string) => ({ success: false, error });
const profileIdSchema = z.string().uuid();

export async function getLockedAccounts(): Promise<LockedAccountsResult> {
  return runAction<LockedAccountsResult, UnlockResult>(
    { name: 'getLockedAccounts', roles: ['admin'] },
    async () => {
      const failed = (error: unknown) => {
        log.error('Failed to fetch locked accounts', error);
        return denied('Failed to fetch locked accounts');
      };

      const { locks, error } = await readAddressLocks();
      if (error) return failed(error);
      if (locks.size === 0) return { success: true, accounts: [] };

      const { data, error: profilesError } = await createAdminClient()
        .from('profiles')
        .select('id, email, full_name')
        .in('email', [...locks.keys()]);
      if (profilesError) return failed(profilesError);

      // An address without an account is locked too, but there is nobody to show.
      const accounts = data.flatMap(({ id, email, full_name }): LockedAccount[] => {
        const lock = email === null ? undefined : locks.get(normalizeEmail(email));
        if (!lock) return [];
        const { failures, lockedUntil } = lock;
        return [{ id, email, fullName: full_name, failedLoginAttempts: failures, lockedUntil }];
      });
      accounts.sort((a, b) => b.lockedUntil.localeCompare(a.lockedUntil));
      return { success: true, accounts };
    },
    denied
  );
}

/** The counters have no audit trigger, so the unlock is written down here, in the form of a profile change. */
async function recordUnlock(adminId: string, profileId: string, failures: number) {
  const { error } = await createAdminClient()
    .from('audit_log')
    .insert({
      entity_type: 'profile',
      entity_id: profileId,
      actor_id: adminId,
      action: 'updated',
      changes: { old: { failed_login_attempts: failures }, new: { failed_login_attempts: 0 } },
    });
  if (error) log.error('Could not write down an unlock', error, { profileId });
}

export async function unlockAccount(profileId: string): Promise<UnlockResult> {
  return runAction<UnlockResult, UnlockResult>(
    { name: 'unlockAccount', roles: ['admin'], write: true },
    async (caller) => {
      const parsed = profileIdSchema.safeParse(profileId);
      if (!parsed.success) return denied('Invalid profileId');
      const failed = (error: unknown) => {
        log.error('Failed to unlock account', error);
        return denied('Failed to unlock account');
      };

      const { data: profile, error } = await createAdminClient()
        .from('profiles')
        .select('email')
        .eq('id', parsed.data)
        .maybeSingle();
      if (error) return failed(error);

      if (profile?.email) {
        const { cleared, error: clearError } = await clearAddressLocks(profile.email);
        if (clearError) return failed(clearError);
        if (cleared > 0) await recordUnlock(caller.profileId, parsed.data, cleared);
      }

      revalidatePath('/dashboard');
      return { success: true };
    },
    denied
  );
}
