import 'server-only';
import type { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

type AdminClient = ReturnType<typeof createAdminClient>;

const refuse = (error: string, status: number) => Response.json({ error }, { status });

/** An `ilike` pattern that matches only `text` itself: `_` is common in addresses. */
const literalPattern = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

/**
 * An account may only be created for an address no profile holds yet, as its
 * own e-mail or as the address it is invited under. Returns the refusal, or
 * null when the address is free.
 *
 * Needs the admin client: the caller's client does not see every profile, and
 * a profile it cannot see would look like a free address. Only a fixed message
 * leaves this function, never the profile.
 */
export async function refuseTakenAddress(
  supabaseAdmin: AdminClient,
  email: string
): Promise<Response | null> {
  const address = email.trim().toLowerCase();
  // Both ignore letter case, like the claim in handle_new_user: `email` is
  // citext, `invite_email` is text and some older values are not lower-cased.
  // Two lookups, not an .or() filter: a `,` or `)` in the address would change
  // which rows match.
  const [byEmail, byInvite] = await Promise.all([
    supabaseAdmin.from('profiles').select('id').eq('email', address).limit(1),
    supabaseAdmin
      .from('profiles')
      .select('id')
      .ilike('invite_email', literalPattern(address))
      .limit(1),
  ]);

  const error = byEmail.error ?? byInvite.error;
  if (error) {
    logger.error('Could not check whether the address is taken:', error);
    return refuse('Internal server error', 500);
  }
  if (byEmail.data?.length) return refuse('User with this email already exists', 409);
  if (byInvite.data?.length) {
    return refuse(
      'A profile with this address is already waiting — send the invite from its card',
      409
    );
  }
  return null;
}

/**
 * Refuses to go on when the new account was attached to a profile that existed
 * before this request (one added after `refuseTakenAddress` ran).
 *
 * The account is left in place on purpose: profiles.user_id is ON DELETE
 * CASCADE, so deleting the account would delete that profile with it.
 */
export function refuseClaimedProfile(
  profile: { id: string; created_at: string; updated_at: string },
  userId: string
): Response | null {
  // Both columns are now() of one transaction only on a freshly inserted row; a claim is an UPDATE.
  if (profile.created_at === profile.updated_at) return null;

  logger.error('New account was attached to an existing profile; needs a manual check', {
    profileId: profile.id,
    userId,
  });
  return refuse('A profile with this address already exists', 409);
}
