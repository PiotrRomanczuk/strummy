import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';
import { PG_PROFILE_ANONYMIZED } from '@/lib/api/pg-error-codes';
import { PROFILE_ANONYMIZED } from '@/lib/auth/shadow-rpc-errors';

type Connect = () => ReturnType<typeof createAdminClient>;
type Account = { userId: string | null; isActive: boolean };
type ProfileUpdate<T> = () => PromiseLike<{ data: T; error: unknown }>;
type Failure = { data: null; error: string; status: 404 | 409 | 500 };
type SaveResult<T> = { data: T; error: null; status: 200 } | Failure;

const BAN_FOREVER = '876000h'; // ~100 years; the auth server has no "forever"
const NO_ROW = 'PGRST116'; // what `.single()` answers when nothing matched

const fail = (error: string, status: Failure['status'] = 500): Failure => ({
  data: null,
  error,
  status,
});

export const NOT_FOUND = fail('User not found', 404);
export const ANONYMIZED = fail(PROFILE_ANONYMIZED, 409);
export const SAVE_FAILED = fail('Could not save the profile');
export const BAN_FAILED = fail('Could not block sign-in, the person was not deactivated');
export const UNBAN_FAILED = fail(
  'The profile is active again, but sign-in is still blocked. Try again'
);

/**
 * The sign-in account of a profile: `profiles.id` is not `auth.users.id`, and
 * the auth server knows only the latter. `userId` is null for a shadow
 * profile, which has no account.
 */
async function readAccount(profileId: string, connect: Connect): Promise<Account | Failure> {
  try {
    const { data, error } = await connect()
      .from('profiles')
      .select('user_id, is_active')
      .eq('id', profileId)
      .maybeSingle();
    if (!error) return data ? { userId: data.user_id, isActive: data.is_active } : NOT_FOUND;
    logger.error('Could not read the sign-in account of a profile:', error, { profileId });
  } catch (error) {
    logger.error('Could not read the sign-in account of a profile:', error, { profileId });
  }
  return SAVE_FAILED;
}

/** Returns whether the account is now in the wanted state. */
async function setBan({ userId }: Account, isBanned: boolean, connect: Connect): Promise<boolean> {
  if (!userId) return true;
  try {
    const { error } = await connect().auth.admin.updateUserById(userId, {
      ban_duration: isBanned ? BAN_FOREVER : 'none',
    });
    if (!error) return true;
    logger.error('Could not change the sign-in ban of an account:', error);
  } catch (error) {
    logger.error('Could not change the sign-in ban of an account:', error);
  }
  return false;
}

async function runUpdate<T>(updateProfile: ProfileUpdate<T>): Promise<SaveResult<T>> {
  try {
    const { data, error } = await updateProfile();
    if (!error) return { data, error: null, status: 200 };
    const { code } = error as { code?: string };
    if (code === NO_ROW) return NOT_FOUND;
    if (code === PG_PROFILE_ANONYMIZED) return ANONYMIZED;
    logger.error('Could not update a profile:', error);
  } catch (error) {
    logger.error('Could not update a profile:', error);
  }
  return SAVE_FAILED;
}

/**
 * Lifts the ban after a failed deactivation, only when the profile is
 * confirmed to be still active: a lost response does not prove that the update
 * did not happen, and an inactive person must stay banned.
 */
async function undoBan(profileId: string, connect: Connect): Promise<void> {
  const now = await readAccount(profileId, connect);
  if ('error' in now) {
    logger.error('Ban kept after a failed deactivation: profile state unknown', undefined, {
      profileId,
    });
  } else if (now.isActive && !(await setBan(now, false, connect))) {
    logger.error(
      'Ban not lifted after a failed deactivation: profile active but banned',
      undefined,
      {
        profileId,
      }
    );
  }
}

/**
 * Runs a profile update and keeps the sign-in ban in step with `isActive`
 * (undefined = the update does not change it). Never throws; `error` is fixed
 * text that is safe to send.
 *
 * When a step fails, the person may be left active but banned, which is logged
 * or answered with an error, but not inactive and able to sign in:
 *  - deactivating: ban, then update. No ban, no update. If the update fails,
 *    `undoBan` lifts the ban only from a profile that is still active.
 *  - reactivating: update, then lift the ban. If lifting fails the person is
 *    still locked out, and repeating the request repairs it.
 * Two concurrent requests for the same person are not serialised.
 *
 * Uses the admin client (bans exist only there), so the caller MUST have
 * checked that the signed-in user is an admin. `connect` exists so a test can
 * hand in an auth server that fails; callers leave it out.
 */
export async function saveWithAccountBan<T>(
  profileId: string,
  isActive: boolean | undefined,
  updateProfile: ProfileUpdate<T>,
  connect: Connect = createAdminClient
): Promise<SaveResult<T>> {
  if (isActive === undefined) return runUpdate(updateProfile);

  const account = await readAccount(profileId, connect);
  if ('error' in account) return account;

  if (!isActive && !(await setBan(account, true, connect))) return BAN_FAILED;

  const result = await runUpdate(updateProfile);
  if (result.error !== null) {
    if (!isActive) await undoBan(profileId, connect);
    return result;
  }

  if (isActive && !(await setBan(account, false, connect))) return UNBAN_FAILED;
  return result;
}
