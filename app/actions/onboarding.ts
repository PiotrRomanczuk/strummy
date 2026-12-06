'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { logger } from '@/lib/logger';
import type { OnboardingSavePayload, OnboardingSaveResult } from '@/types/onboarding';
import {
  fileTeacherRequest,
  namesFromMetadata,
  saveStudentPreferences,
  saveTeacherAnswers,
  skillLevelUpdate,
} from './onboarding.helpers';

/**
 * Create the `profiles` row for an authenticated user that has none.
 *
 * Mirrors what `trigger_handle_new_user` writes on sign-up, so a row healed
 * here is indistinguishable from one created normally. Returns the new profile
 * id, or null if the insert failed (the caller reports the generic error).
 */
async function createMissingProfile(
  adminClient: ReturnType<typeof createAdminClient>,
  user: { id: string; email?: string; user_metadata?: Record<string, unknown> }
): Promise<string | null> {
  logger.warn('[onboarding] no profile row for authenticated user — creating one', {
    userId: user.id,
  });

  const { data, error } = await adminClient
    .from('profiles')
    .insert({
      user_id: user.id,
      email: user.email ?? '',
      first_name: (user.user_metadata?.first_name as string) || '',
      last_name: (user.user_metadata?.last_name as string) || '',
    })
    .select('id')
    .single();

  if (error || !data) {
    logger.error('[onboarding] could not create missing profile', error);
    return null;
  }
  return data.id;
}

type ProfileFlags = {
  id: string;
  is_student: boolean | null;
  is_teacher: boolean | null;
  is_admin: boolean | null;
  onboarding_completed: boolean | null;
  skill_level: string | null;
};

/**
 * Onboarding is only legitimate for a profile that has no role yet. The page
 * already redirects role-holders, but the action is callable directly: an
 * invited student (is_student set by the teacher's invite) could otherwise
 * post `role: 'teacher'`.
 */
const hasAnyRole = (p: ProfileFlags): boolean =>
  Boolean(p.is_student || p.is_teacher || p.is_admin);

/**
 * An invited student already holds the student role but has not answered the
 * journey step. They may save it — as a student, once — without the role flags
 * being written at all.
 */
const isJourneyOnlySave = (p: ProfileFlags, role: OnboardingSavePayload['role']): boolean =>
  Boolean(p.is_student && !p.is_teacher && !p.is_admin && !p.onboarding_completed) &&
  role === 'student';

/**
 * Role flags this save may write. Onboarding NEVER grants staff access: anyone
 * with an auth account reaches it (GoTrue sign-up and Google bypass the
 * invite-only `signUp` action), so "I teach" only files a request and leaves
 * the account role-less — pending — until an admin grants the teacher role.
 * "I take lessons" may still self-assign the student role, which reads only
 * the caller's own rows.
 */
const roleUpdate = (journeyOnly: boolean, wantsToTeach: boolean) => {
  if (journeyOnly) return {};
  return { is_student: !wantsToTeach, is_teacher: false };
};

/**
 * Persists the onboarding wizard's answers. Returns a result rather than
 * redirecting, so the wizard can show its "Done" step before navigating.
 */
export async function saveOnboarding(
  payload: OnboardingSavePayload
): Promise<OnboardingSaveResult> {
  const { isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: 'Unauthorized' };

  const adminClient = createAdminClient();
  const wantsToTeach = payload.role === 'teacher';

  try {
    // profiles.id is an independent PK (≠ auth.uid()): resolve it once and
    // write in profile-id space (the class of bug 20260727140000 swept out).
    const { data: profile, error: profileLookupError } = await adminClient
      .from('profiles')
      .select('id, is_student, is_teacher, is_admin, onboarding_completed, skill_level')
      .eq('user_id', user.id)
      .maybeSingle<ProfileFlags>();

    if (profileLookupError) {
      logger.error('[onboarding] profile lookup failed', profileLookupError);
      return { error: 'Failed to update profile' };
    }

    const journeyOnly = Boolean(profile && isJourneyOnlySave(profile, payload.role));
    if (profile && hasAnyRole(profile) && !journeyOnly) {
      logger.warn('[onboarding] rejected role change for a profile that already has a role', {
        userId: user.id,
        requestedRole: payload.role,
      });
      return { error: 'Onboarding is already complete for this account' };
    }

    // A signed-in user with no profile row is stuck in a redirect loop (the
    // 2026-08-17 demo cohort); heal it here, mirroring trigger_handle_new_user.
    const profileId = profile?.id ?? (await createMissingProfile(adminClient, user));
    if (!profileId) return { error: 'Failed to update profile' };

    const { error: profileError } = await adminClient
      .from('profiles')
      .update({
        // Invited students have no name metadata: never blank the teacher's name.
        ...namesFromMetadata(user.user_metadata),
        ...roleUpdate(journeyOnly, wantsToTeach),
        // skill_level is single-sourced on profiles; an unchanged answer writes nothing.
        ...(wantsToTeach
          ? {}
          : skillLevelUpdate(profile?.skill_level, payload.student?.skillLevel)),
        onboarding_completed: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profileId);
    if (profileError) {
      logger.error('[onboarding] profile update failed', profileError);
      return { error: 'Failed to update profile' };
    }

    if (wantsToTeach && payload.teacher) {
      await saveTeacherAnswers(profileId, payload.teacher);
      await fileTeacherRequest(supabase, user.email, payload.teacher);
    }
    if (!wantsToTeach && payload.student) await saveStudentPreferences(profileId, payload.student);
  } catch (error) {
    logger.error('[onboarding] unexpected error', error);
    return { error: 'An unexpected error occurred' };
  }

  revalidatePath('/dashboard');
  return wantsToTeach ? { ok: true, pendingApproval: true } : { ok: true };
}
