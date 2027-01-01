import { findAccountById, inviteAccount, sendPasswordLink } from '@/lib/auth/accounts';
import type { InviteMetadata } from '@/lib/auth/invite-metadata';
import type { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';

const log = createLogger('invite-delivery');

type SessionClient = Awaited<ReturnType<typeof createClient>>;

/**
 * How an existing auth account is (re-)invited.
 * - `invite`: never signed in → a fresh GoTrue invite.
 * - `password-link`: the address is confirmed but there is no credential: the
 *   person opened the invite and closed the tab at "set your password", or an
 *   admin made the account. GoTrue refuses an invite to a confirmed user, so
 *   they get a recovery link that lands on the same set-your-password page.
 */
export type InviteDelivery = 'invite' | 'password-link';

export const ALREADY_SIGNED_IN = 'User has already signed in — no invite needed';
/** The check itself failed. Reads as "try again", and never as ALREADY_SIGNED_IN. */
export const SIGN_IN_CHECK_FAILED = 'Could not check the account. Try again in a moment.';

/**
 * Decides the delivery for a profile that already has an auth account, or
 * throws ALREADY_SIGNED_IN for one that can sign in (parent-link relies on the
 * message). "Can sign in" comes from `profiles_signed_in` — signed in AND
 * holds a password or an OAuth identity (20261203134000) — not from
 * last_sign_in_at alone, which the invite link itself sets.
 *
 * `supabase` is the CALLER's session client: the RPC is admin/teacher-gated
 * and the caller's role was checked by sendUserInvite before this runs.
 */
export async function resolveInviteDelivery(
  supabase: SessionClient,
  profileId: string,
  authUserId: string
): Promise<InviteDelivery> {
  const { data: claimed, error } = await supabase.rpc('profiles_signed_in', {
    p_profile_ids: [profileId],
  });
  if (error) {
    // Unknown is not "never signed in": nothing is sent and the account stays as it is.
    log.error('Credential lookup failed', error);
    throw new Error(SIGN_IN_CHECK_FAILED);
  }
  if ((claimed ?? []).length > 0) throw new Error(ALREADY_SIGNED_IN);

  const { account, error: readError } = await findAccountById(authUserId);
  // The same for the account itself: an invite rewrites its metadata.
  if (readError) throw new Error(`Could not read the invited account: ${readError.message}`);
  // A confirmation cannot be taken back: GoTrue ignores `email_confirm: false`.
  const isConfirmed = account?.lastSignInAt || account?.emailVerified;
  return isConfirmed ? 'password-link' : 'invite';
}

/**
 * Sends the e-mail for the chosen delivery; both land on /accept-invitation.
 * `metadata` (inviter name) goes with a first invite only — a password link
 * reaches an existing account whose metadata is already set.
 */
export async function dispatchInvite(
  address: string,
  delivery: InviteDelivery,
  baseUrl: string,
  metadata?: InviteMetadata
): Promise<{ message: string } | null> {
  const redirectTo = `${baseUrl}/accept-invitation`;
  const { error } =
    delivery === 'password-link'
      ? await sendPasswordLink(address, redirectTo)
      : await inviteAccount(address, { redirectTo, metadata });
  return error ? { message: error.message } : null;
}
