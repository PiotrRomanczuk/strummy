import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, TablesUpdate } from '@/types/database.types';
import { createLogger } from '@/lib/logger';
import type { ExpectedPerson } from '@/lib/services/expected-profile';
import { normalizeEmail } from '@/lib/services/profile-email-lookup';

const log = createLogger('existing-account-role');

const ROLE_FLAG = {
  student: { is_student: true },
  teacher: { is_teacher: true },
  admin: { is_admin: true },
} as const satisfies Record<ExpectedPerson['role'], TablesUpdate<'profiles'>>;

/** The picked role on top of the ones already there; a typed name or phone only where none is stored. */
function addedRole(
  stored: { full_name: string | null; phone: string | null },
  person: ExpectedPerson
): TablesUpdate<'profiles'> {
  const updates: TablesUpdate<'profiles'> = { ...ROLE_FLAG[person.role] };
  if (!stored.full_name?.trim() && person.fullName) updates.full_name = person.fullName;
  if (!stored.phone?.trim() && person.phone) updates.phone = person.phone;
  return updates;
}

/**
 * `profiles.email` is written when the account is created and does not follow
 * a later change of address, so a match may be an account that now belongs to
 * another address. Throws unless the account still signs in with `email`.
 */
async function requireCurrentAddress(
  admin: SupabaseClient<Database>,
  userId: string,
  email: string
): Promise<void> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error) {
    log.error('Could not read the account of an invited address', error);
    throw new Error('Failed to invite user: the address could not be checked');
  }
  if (normalizeEmail(data.user.email ?? '') !== normalizeEmail(email)) {
    log.warn('Invited address is recorded for an account that uses another one', { userId });
    throw new Error(
      'Failed to invite user: this address is recorded for an account that now uses another one'
    );
  }
}

/**
 * Inviting an address that already has a sign-in account only adds the picked
 * role: the person's other roles stay (an admin invited as a teacher is still
 * an admin), and the typed name and phone fill in only what is empty.
 *
 * Returns the account id (`auth.users.id`), or null when the address has no
 * account yet. Needs the service-role client: the caller has checked the role.
 * `actorId` is the inviting admin's account id, for the log.
 */
export async function addRoleToExistingAccount(
  admin: SupabaseClient<Database>,
  person: ExpectedPerson,
  actorId: string
): Promise<string | null> {
  // `profiles.email` is unique and citext, so letter case does not matter.
  const { data: profile, error } = await admin
    .from('profiles')
    .select('id, user_id, full_name, phone')
    .eq('email', normalizeEmail(person.email))
    .maybeSingle();
  if (error) {
    log.error('Could not check whether the invited address has an account', error);
    throw new Error('Failed to invite user: the address could not be checked');
  }
  if (!profile?.user_id) return null;
  await requireCurrentAddress(admin, profile.user_id, person.email);

  const { error: updateError } = await admin
    .from('profiles')
    .update(addedRole(profile, person))
    .eq('id', profile.id);
  if (updateError) {
    log.error('Could not add a role to an existing account', updateError);
    throw new Error('Failed to invite user: the role could not be saved');
  }
  log.info('Role added to an existing account', {
    actorId,
    targetProfileId: profile.id,
    role: person.role,
  });
  return profile.user_id;
}

/**
 * The same for the account an invite has just created. `handle_new_user` gave
 * it the profile that waited for the address, which may be a student's card
 * with their name and phone, so nothing stored there is replaced. The profile
 * is found by `user_id`: its own id is not the account's. False when the role
 * could not be saved; the mail is already out then.
 */
export async function addRoleToInvitedAccount(
  admin: SupabaseClient<Database>,
  person: ExpectedPerson,
  authUserId: string
): Promise<boolean> {
  const { data: profile, error } = await admin
    .from('profiles')
    .select('id, full_name, phone')
    .eq('user_id', authUserId)
    .single();
  if (error || !profile) {
    log.error('Could not find the profile of an invited account', error);
    return false;
  }
  const { error: updateError } = await admin
    .from('profiles')
    .update(addedRole(profile, person))
    .eq('id', profile.id);
  if (updateError) log.error('Could not save the role of an invited account', updateError);
  return !updateError;
}
