import type { User } from '@supabase/supabase-js';
import type { SessionUser } from '@/lib/auth/session-user';

/**
 * `password_pending` in user_metadata marks an invited account whose owner has
 * not chosen a password yet (#3732). Opening the invite link signs the student
 * in, and GoTrue stores a password hash at that moment, so the database cannot
 * tell; the flag can. Set with the invite (`inviteMetadataFor`), cleared by the
 * forms that set the password. Client-safe: no server imports.
 */
export const PASSWORD_PENDING_SET = { password_pending: true } as const;
export const PASSWORD_PENDING_CLEARED = { password_pending: false } as const;

/**
 * The server hands out `SessionUser` (`metadata`); the browser still holds the
 * auth server's own user (`user_metadata`) until its seam lands.
 */
type PasswordPendingSource = Pick<SessionUser, 'metadata'> | Pick<User, 'user_metadata'>;

/** True for an invited account whose owner has not chosen a password yet. */
export function isPasswordPending(user: PasswordPendingSource | null | undefined): boolean {
  if (!user) return false;
  const metadata = 'metadata' in user ? user.metadata : user.user_metadata;
  return metadata?.password_pending === true;
}

/**
 * True when the account can sign in through a provider such as Google: that
 * is its credential, so it never has to choose a password. Same test as
 * `public.current_user_has_credential()`.
 */
export function hasProviderIdentity(user: Pick<User, 'identities'> | null | undefined): boolean {
  return (user?.identities ?? []).some((identity) => identity.provider !== 'email');
}
