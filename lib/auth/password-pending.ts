import type { User } from '@supabase/supabase-js';

/**
 * `password_pending` in user_metadata marks an invited account whose owner has
 * not chosen a password yet (#3732). Opening the invite link signs the student
 * in, and GoTrue stores a password hash at that moment, so the database cannot
 * tell; the flag can. Set with the invite (`inviteMetadataFor`), cleared by the
 * forms that set the password. Client-safe: no server imports.
 */
export const PASSWORD_PENDING_SET = { password_pending: true } as const;
export const PASSWORD_PENDING_CLEARED = { password_pending: false } as const;

/** True for an invited account whose owner has not chosen a password yet. */
export function isPasswordPending(user: Pick<User, 'user_metadata'> | null | undefined): boolean {
  return user?.user_metadata?.password_pending === true;
}
