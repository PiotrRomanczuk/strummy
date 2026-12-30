'use server';

import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/auth/action-auth';
import { createLogger } from '@/lib/logger';
import { updateProfileOnOwnSession } from '@/lib/auth/profile-own-session';

/**
 * Admin lockout visibility (spec 06.6). Enforcement lives in
 * `lib/auth/account-lockout.ts`; this surfaces locked accounts to admins and
 * lets them clear a lock. Both counters (`failed_login_attempts`,
 * `locked_until`) are cleared together so a stale `locked_until` cannot re-lock.
 *
 * `runAction` has checked that the caller is an admin before either client is
 * used. An unlock is saved on the admin's own session, so that the audit log
 * names them. The admin client lists the locked accounts and unlocks the ones
 * RLS hides from an admin: the demo accounts.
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
const UNLOCKED = { failed_login_attempts: 0, locked_until: null };

export async function getLockedAccounts(): Promise<LockedAccountsResult> {
  return runAction<LockedAccountsResult, UnlockResult>(
    { name: 'getLockedAccounts', roles: ['admin'] },
    async () => {
      const { data, error } = await createAdminClient()
        .from('profiles')
        .select('id, email, full_name, failed_login_attempts, locked_until')
        .gt('locked_until', new Date().toISOString())
        .order('locked_until', { ascending: false });

      if (error) {
        log.error('Failed to fetch locked accounts', error);
        return { success: false, error: 'Failed to fetch locked accounts' };
      }

      const accounts: LockedAccount[] = (data ?? []).map((row) => ({
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        failedLoginAttempts: row.failed_login_attempts ?? 0,
        lockedUntil: row.locked_until as string,
      }));
      return { success: true, accounts };
    },
    denied
  );
}

export async function unlockAccount(profileId: string): Promise<UnlockResult> {
  return runAction<UnlockResult, UnlockResult>(
    { name: 'unlockAccount', roles: ['admin'], write: true },
    async () => {
      const parsed = profileIdSchema.safeParse(profileId);
      if (!parsed.success) return { success: false, error: 'Invalid profileId' };

      if (!(await updateProfileOnOwnSession(parsed.data, UNLOCKED))) {
        const { error } = await createAdminClient()
          .from('profiles')
          .update(UNLOCKED)
          .eq('id', parsed.data);
        if (error) {
          log.error('Failed to unlock account', error);
          return { success: false, error: 'Failed to unlock account' };
        }
      }

      revalidatePath('/dashboard');
      return { success: true };
    },
    denied
  );
}
