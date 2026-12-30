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
 * - `password_pending` (`password-pending.ts`): the invitee has not chosen a
 *   password yet (#3732).
 */
export type InviteMetadata = { inviter_name?: string; password_pending: true };

export async function inviteMetadataFor(
  admin: SupabaseClient<Database>,
  inviterAuthUserId: string
): Promise<InviteMetadata> {
  try {
    const { data, error } = await admin
      .from('profiles')
      .select('full_name')
      .eq('user_id', inviterAuthUserId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const name = data?.full_name?.trim();
    return name ? { inviter_name: name, ...PASSWORD_PENDING_SET } : { ...PASSWORD_PENDING_SET };
  } catch (error) {
    // The invite still goes out, only without the name.
    logger.warn('[invite] could not read the inviter name', { error: String(error) });
    return { ...PASSWORD_PENDING_SET };
  }
}
