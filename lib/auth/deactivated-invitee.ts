import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { isActiveProfile } from '@/lib/auth/loadAuthedProfile';
import { createLogger } from '@/lib/logger';
import { normalizeEmail } from '@/lib/services/profile-email-lookup';

const log = createLogger('deactivated-invitee');

/**
 * Whether an address belongs to a person who has been deactivated. Such a
 * person is not invited and gets no role: an admin activates them first, on
 * purpose and by hand (owner decision, 2026-12-24).
 *
 * Asked before an invite writes or mails anything. The address of an account
 * wins over an address waiting for an invite, as in `findProfileByEmail`.
 * Several unclaimed profiles may wait on one address (siblings on a parent's),
 * so there one active profile is enough to go on. A deleted account no longer
 * holds its address, which makes it a new one.
 *
 * Needs the service-role client: the caller has checked the role.
 */
export async function isDeactivatedInvitee(
  admin: SupabaseClient<Database>,
  email: string
): Promise<boolean> {
  for (const column of ['email', 'invite_email'] as const) {
    const { data, error } = await admin
      .from('profiles')
      .select('is_active, deleted_at')
      .eq(column, normalizeEmail(email));
    if (error) {
      log.error('Could not check whether the invited person is active', error);
      throw new Error('Failed to invite user: the address could not be checked');
    }
    if (data.length > 0) return !data.some((profile) => isActiveProfile(profile));
  }
  return false;
}
