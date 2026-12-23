import { randomUUID } from 'crypto';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { SupabaseClient } from '@supabase/supabase-js';
import { normalizeEmail } from '@/lib/services/profile-email-lookup';
// import { TablesInsert } from '@/types/database.types'; // Types are incorrect

/** What a caller is told when the insert fails; the database's own text is only logged. */
export const SHADOW_CREATE_FAILED = 'Failed to create the student profile';

/**
 * Create a shadow student profile (no auth user yet).
 * Pass a supabaseClient (e.g. admin) for server-side/webhook contexts without a user session.
 */
export async function createShadowStudent(
  email: string,
  firstName: string,
  lastName: string,
  supabaseClient?: SupabaseClient
): Promise<{ success: boolean; profileId?: string; error?: string }> {
  const supabase = supabaseClient ?? (await createClient());

  const fullName = `${firstName} ${lastName}`.trim();

  // The address also goes to invite_email: the "to invite" card and
  // sendUserInvite read it there, like for Cal.com shadows (OP 1498).
  const address = normalizeEmail(email);
  // The id is made here so the insert need not return the row: the link that
  // lets a teacher read it is added right after (20261223150000 allows the
  // read inside the insert only for older code).
  const profileId = randomUUID();
  const profileData = {
    id: profileId,
    email: address,
    invite_email: address || null,
    full_name: fullName,
    is_student: true,
    is_teacher: false,
    is_admin: false,
    is_shadow: true,
    user_id: null, // Shadow profile
  };

  const { error } = await supabase.from('profiles').insert(profileData);

  if (error) {
    logger.error('Error creating shadow student:', error);
    return { success: false, error: SHADOW_CREATE_FAILED };
  }

  return { success: true, profileId };
}
