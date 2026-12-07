import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createLogger } from '@/lib/logger';
import { createShadowStudent } from '@/lib/services/import-utils';
import { findProfileByEmail, normalizeEmail } from '@/lib/services/profile-email-lookup';
import { linkStudentToTeacher } from '@/lib/services/teacher-students';

const log = createLogger('shadow-profile');

/** Refusal for an address some profile already holds; it says nothing about that profile. */
export const SHADOW_ADDRESS_TAKEN = 'A profile with this email address already exists';

/** The signed-in teacher or admin creating the profile (a PROFILE id). */
export type ShadowCreator = { profileId: string; isTeacher: boolean };

/**
 * Create a shadow student (no sign-in account yet) for `studentEmail` through
 * the shared path, `createShadowStudent`: `is_shadow: true`, no `user_id`.
 *
 * An address that already belongs to a profile (`email` or `invite_email`) is
 * refused. An existing profile is never changed, re-addressed, merged or
 * deleted here — the old path did all four. A teacher is linked to the new
 * student (`ensure_teacher_student_link`); an admin who is not a teacher is not.
 * Needs the service-role client; the caller has checked the role already.
 */
export async function createShadowProfileFor(
  admin: SupabaseClient<Database>,
  creator: ShadowCreator,
  studentEmail: string
): Promise<string> {
  const address = normalizeEmail(studentEmail);
  if (!address) throw new Error('An email address is required');
  if (await findProfileByEmail(admin, address)) throw new Error(SHADOW_ADDRESS_TAKEN);

  const displayName = address.split('@')[0] || 'New';
  const created = await createShadowStudent(address, displayName, '', admin);
  if (!created.success || !created.profileId) {
    throw new Error(`Failed to create the student profile: ${created.error ?? 'unknown error'}`);
  }

  if (creator.isTeacher) {
    const { error } = await linkStudentToTeacher(admin, creator.profileId, created.profileId);
    // The profile stands either way; nobody teaches it yet, so the teacher may
    // still give it a first lesson (may_teach_student).
    if (error) log.error('Could not link the new student to its teacher', { error });
  }
  return created.profileId;
}
