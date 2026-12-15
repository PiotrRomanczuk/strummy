import type { createAdminClient } from '@/lib/supabase/admin';
import type { InviteMetadata } from '@/lib/auth/invite-metadata';
import type { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

type AdminClient = ReturnType<typeof createAdminClient>;
type SessionClient = Awaited<ReturnType<typeof createClient>>;

/**
 * How an existing auth account is (re-)invited.
 * - `invite`: never signed in → a fresh GoTrue invite.
 * - `password-link`: opened the invite (so GoTrue counts a sign-in) but holds
 *   no credential — closed the tab at "set your password". GoTrue refuses a
 *   second invite to a confirmed user, so they get a recovery link that lands
 *   on the same set-your-password page.
 */
export type InviteDelivery = 'invite' | 'password-link';

export const ALREADY_SIGNED_IN = 'User has already signed in — no invite needed';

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
  supabaseAdmin: AdminClient,
  profileId: string,
  authUserId: string
): Promise<InviteDelivery> {
  const { data: claimed, error } = await supabase.rpc('profiles_signed_in', {
    p_profile_ids: [profileId],
  });
  if (error) logger.warn('[invite] credential lookup failed', { message: error.message });
  if ((claimed ?? []).length > 0) throw new Error(ALREADY_SIGNED_IN);

  const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(authUserId);
  if (authUser?.user?.last_sign_in_at) return 'password-link';

  // Clears email confirmation so the invite link works on an already-
  // confirmed but never-signed-in user.
  await supabaseAdmin.auth.admin.updateUserById(authUserId, { email_confirm: false });
  return 'invite';
}

/**
 * Sends the e-mail for the chosen delivery; both land on /accept-invitation.
 * `metadata` (inviter name) goes with a first invite only — a password link
 * reaches an existing account whose metadata is already set.
 */
export async function dispatchInvite(
  supabaseAdmin: AdminClient,
  address: string,
  delivery: InviteDelivery,
  baseUrl: string,
  metadata?: InviteMetadata
): Promise<{ message: string } | null> {
  const redirectTo = `${baseUrl}/accept-invitation`;
  const { error } =
    delivery === 'password-link'
      ? await supabaseAdmin.auth.resetPasswordForEmail(address, { redirectTo })
      : await supabaseAdmin.auth.admin.inviteUserByEmail(address, { redirectTo, data: metadata });
  return error ? { message: error.message } : null;
}
