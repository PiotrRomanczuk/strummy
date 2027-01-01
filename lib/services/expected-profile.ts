import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createLogger } from '@/lib/logger';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';

const log = createLogger('expected-profile');

export interface ExpectedPerson {
  email: string;
  fullName: string;
  phone?: string;
  role: 'student' | 'teacher' | 'admin';
}

/**
 * The auth server creates an account only for an address a profile is waiting
 * for (migration 20261222210000), so an invite needs the profile first;
 * `handle_new_user` claims it when the account appears.
 *
 * Returns the id of the profile created here, or null when one already holds
 * the address. Needs the service-role client: the caller has checked the role.
 */
export async function createExpectedProfile(
  admin: SupabaseClient<Database>,
  person: ExpectedPerson
): Promise<string | null> {
  if (await findProfileByEmail(admin, person.email)) return null;

  const { data, error } = await admin
    .from('profiles')
    .insert({
      invite_email: person.email,
      full_name: person.fullName,
      phone: person.phone || null,
      is_shadow: true,
      is_student: person.role === 'student',
      is_teacher: person.role === 'teacher',
      is_admin: person.role === 'admin',
    })
    .select('id')
    .single();
  if (error || !data) {
    log.error('Could not create the profile for an invite', error);
    throw new Error('Failed to invite user: the profile could not be created');
  }
  return data.id;
}

/** Removes a profile created for an invite that was never sent; a claimed one stays. */
export async function removeExpectedProfile(
  admin: SupabaseClient<Database>,
  profileId: string | null
): Promise<void> {
  if (!profileId) return;
  const { error } = await admin.from('profiles').delete().eq('id', profileId).is('user_id', null);
  if (error) log.error('Could not remove the profile of a failed invite', { error, profileId });
}
