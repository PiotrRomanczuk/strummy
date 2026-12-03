import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { SupabaseClient } from '@supabase/supabase-js';
import { normalizeEmail } from '@/lib/services/profile-email-lookup';
// import { TablesInsert } from '@/types/database.types'; // Types are incorrect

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

  // Use correct column names
  const profileData = {
    email: normalizeEmail(email),
    full_name: fullName,
    is_student: true,
    is_teacher: false,
    is_admin: false,
    is_shadow: true,
    user_id: null, // Shadow profile
  };

  const { data, error } = await supabase
    .from('profiles')
    .insert(profileData)
    .select('id')
    .single();

  if (error) {
    logger.error('Error creating shadow student:', error);
    return { success: false, error: error.message };
  }

  return { success: true, profileId: data.id.toString() };
}
