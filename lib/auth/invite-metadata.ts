import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { logger } from '@/lib/logger';
import { PASSWORD_PENDING_SET } from './password-pending';

/**
 * User metadata passed with `inviteAccount` (`accounts.ts`).
 *
 * - `inviter_name` lets the invite template (`public/email/invite.html`) name
 *   the person who invited: GoTrue exposes it as `{{ .Data.inviter_name }}`.
 *   Without a name the template falls back to a neutral "your guitar teacher".
 *   The key is deliberately not first_name/last_name/full_name:
 *   handle_new_user reads those from the same metadata to name the NEW profile.
 * - `invited_as_teacher` picks the mail's text for a teacher. It is text only:
 *   the owner of an account can edit its metadata, so no right may follow from
 *   it. Present or absent, never false, because the template tests presence.
 * - `password_pending` (`password-pending.ts`): the invitee has not chosen a
 *   password yet (#3732).
 */
export type InviteMetadata = {
  inviter_name?: string;
  invited_as_teacher?: true;
  password_pending: true;
};

export async function inviteMetadataFor(
  admin: SupabaseClient<Database>,
  inviterAuthUserId: string,
  isTeacherInvited = false
): Promise<InviteMetadata> {
  const base: InviteMetadata = {
    ...(isTeacherInvited && { invited_as_teacher: true }),
    ...PASSWORD_PENDING_SET,
  };
  try {
    const { data, error } = await admin
      .from('profiles')
      .select('full_name')
      .eq('user_id', inviterAuthUserId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const name = data?.full_name?.trim();
    return name ? { inviter_name: name, ...base } : base;
  } catch (error) {
    // The invite still goes out, only without the name.
    logger.warn('[invite] could not read the inviter name', { error: String(error) });
    return base;
  }
}
