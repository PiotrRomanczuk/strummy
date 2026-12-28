import 'server-only';
import type { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

type AdminClient = ReturnType<typeof createAdminClient>;

const refuse = (error: string, status: number) => Response.json({ error }, { status });

/** The one answer to a taken address, whichever profile holds it and how. */
export const ADDRESS_TAKEN = 'A profile with this address already exists';

export const addressTaken = () => refuse(ADDRESS_TAKEN, 409);

/** An `ilike` pattern that matches only `text` itself: `_` is common in addresses. */
const literalPattern = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

/**
 * An account may only be created (and an invite address only set) for an
 * address no profile holds yet, as its own e-mail or as the address it is
 * invited under. `exceptProfileId` is the profile the address is meant for: it
 * may hold it already. Returns the refusal, or null when the address is free.
 *
 * Needs the admin client: the caller's client does not see every profile, and
 * a profile it cannot see would look like a free address. Only a fixed message
 * leaves this function, never the profile.
 */
export async function refuseTakenAddress(
  supabaseAdmin: AdminClient,
  email: string,
  exceptProfileId?: string
): Promise<Response | null> {
  const address = email.trim().toLowerCase();
  const isTaken = (rows: { id: string }[] | null) =>
    (rows ?? []).some((row) => row.id !== exceptProfileId);
  // Both ignore letter case, like the claim in handle_new_user: `email` is
  // citext, `invite_email` is text and some older values are not lower-cased.
  // Two lookups, not an .or() filter: a `,` or `)` in the address would change
  // which rows match.
  const [byEmail, byInvite] = await Promise.all([
    // Two rows are enough: at most one of them is `exceptProfileId`.
    supabaseAdmin.from('profiles').select('id').eq('email', address).limit(2),
    supabaseAdmin
      .from('profiles')
      .select('id')
      .ilike('invite_email', literalPattern(address))
      .limit(2),
  ]);

  const error = byEmail.error ?? byInvite.error;
  if (error) {
    logger.error('Could not check whether the address is taken:', error);
    return refuse('Internal server error', 500);
  }
  if (isTaken(byEmail.data) || isTaken(byInvite.data)) return addressTaken();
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
  return addressTaken();
}
