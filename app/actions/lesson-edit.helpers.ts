import { createAdminClient } from '@/lib/supabase/admin';
import { createShadowStudent } from '@/lib/services/import-utils';
import { findProfileByEmail, normalizeEmail } from '@/lib/services/profile-email-lookup';
import { logger } from '@/lib/logger';
import { linkNewShadowOrRollBack } from '@/lib/services/shadow-profile';

/** `serverError`: the lookup or the new profile failed on our side, not because of the input. */
export type ResolveStudentResult =
  | { ok: true; studentId: string }
  | { ok: false; error: string; ambiguous?: boolean; serverError?: boolean };

/**
 * Resolve a lesson form's student selection to a profile id.
 *
 * - An explicit `studentId` is returned as-is.
 * - An `email` is matched against existing profiles on both `email` and
 *   `invite_email` (a student the teacher already invited), normalised.
 *   A match that is not a student is refused rather than reused or duplicated.
 *   An unmatched email creates a shadow profile inline (`is_shadow = true`,
 *   `user_id = null`). With `linkTeacherId` (a teacher scheduling their own
 *   new student) the new profile is linked to that teacher first: a lesson
 *   no longer starts a collaboration for a teacher. An admin's lesson makes
 *   the link itself, so admins pass nothing.
 *
 * Profile match/insert run on the admin client because `insert_profile_admin_only`
 * blocks teachers from inserting profiles under RLS.
 */
export async function resolveStudent(
  studentId: string | undefined,
  email: string | undefined,
  linkTeacherId?: string
): Promise<ResolveStudentResult> {
  if (studentId) return { ok: true, studentId };

  const normalized = normalizeEmail(email ?? '');
  if (!normalized) return { ok: false, error: 'Select a student or enter an email' };

  const admin = createAdminClient();
  let match;
  try {
    match = await findProfileByEmail(admin, normalized);
  } catch (error) {
    logger.error('Lesson form: student lookup by email failed', { error });
    return { ok: false, error: 'Could not look up the student — try again', serverError: true };
  }

  if (match?.is_student) return { ok: true, studentId: match.id };
  if (match) {
    return {
      ok: false,
      ambiguous: true,
      error: 'That email belongs to an account that is not a student — pick the student instead.',
    };
  }

  const [firstName, ...rest] = normalized.split('@')[0].split(/[._-]+/);
  // `||`, not `??`: split() never yields undefined, but a local part starting with
  // a separator (".emma@…") yields an empty first segment, which is what the
  // fallback is actually guarding against.
  const created = await createShadowStudent(normalized, firstName || 'New', rest.join(' '), admin);
  if (!created.success || !created.profileId) {
    return { ok: false, error: 'Could not create student', serverError: true };
  }
  if (linkTeacherId && !(await linkNewShadowOrRollBack(admin, linkTeacherId, created.profileId))) {
    return { ok: false, error: 'Could not create student', serverError: true };
  }
  return { ok: true, studentId: created.profileId };
}
