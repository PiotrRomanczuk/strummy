'use server';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { runWithRequestContext, generateRequestId, logger } from '@/lib/logger';
import type { ActionCaller } from '@/lib/auth/action-auth';
import type { OnboardingSavePayload, OnboardingSaveResult } from '@/types/onboarding';
import { OnboardingSavePayloadSchema } from '@/schemas/OnboardingSchema';
import { resolveOnboardingCaller } from './onboarding.caller';
import {
  fileTeacherRequest,
  namesFromMetadata,
  saveStudentPreferences,
  saveTeacherAnswers,
  skillLevelUpdate,
} from './onboarding.helpers';

type ProfileState = {
  onboarding_completed: boolean | null;
  skill_level: string | null;
};

/**
 * Onboarding is only legitimate for an account that has no role yet — admin,
 * teacher, student and parent all count. The page already redirects
 * role-holders, but the action is callable directly: an invited student
 * (is_student set by the teacher's invite) could otherwise post
 * `role: 'teacher'`, and a parent could post `role: 'student'`.
 */
const hasAnyRole = (c: ActionCaller): boolean =>
  c.isStudent || c.isTeacher || c.isAdmin || c.isParent;

/**
 * An invited student already holds the student role but has not answered the
 * journey step. They may save it — as a student, once — without the role flags
 * being written at all.
 */
const isJourneyOnlySave = (
  c: ActionCaller,
  p: ProfileState | null,
  role: OnboardingSavePayload['role']
): boolean =>
  c.isStudent &&
  !c.isTeacher &&
  !c.isAdmin &&
  !c.isParent &&
  !p?.onboarding_completed &&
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
export async function saveOnboarding(input: OnboardingSavePayload): Promise<OnboardingSaveResult> {
  // The client is untrusted: check the shape before anything reads the database.
  const parsed = OnboardingSavePayloadSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid onboarding data' };
  const payload: OnboardingSavePayload = parsed.data;

  const auth = await resolveOnboardingCaller();
  if ('error' in auth) return { error: auth.error };

  const { user, profileId } = auth.caller;
  const context = { requestId: generateRequestId(), userId: user.id, profileId };
  return runWithRequestContext(context, () => saveForCaller(auth.caller, payload));
}

async function saveForCaller(
  caller: ActionCaller,
  payload: OnboardingSavePayload
): Promise<OnboardingSaveResult> {
  const { user, profileId } = caller;
  const wantsToTeach = payload.role === 'teacher';
  const adminClient = createAdminClient();

  try {
    // profiles.id is an independent PK (≠ auth.uid()): the gate resolved it
    // once, and every write below is in profile-id space.
    const { data: profile, error: profileLookupError } = await adminClient
      .from('profiles')
      .select('onboarding_completed, skill_level')
      .eq('id', profileId)
      .maybeSingle<ProfileState>();

    if (profileLookupError) {
      logger.error('[onboarding] profile lookup failed', profileLookupError);
      return { error: 'Failed to update profile' };
    }

    const journeyOnly = isJourneyOnlySave(caller, profile, payload.role);
    if (hasAnyRole(caller) && !journeyOnly) {
      logger.warn('[onboarding] rejected role change for a profile that already has a role', {
        userId: user.id,
        requestedRole: payload.role,
      });
      return { error: 'Onboarding is already complete for this account' };
    }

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
      await fileTeacherRequest(await createClient(), user.email, payload.teacher);
    }
    if (!wantsToTeach && payload.student) await saveStudentPreferences(profileId, payload.student);
  } catch (error) {
    logger.error('[onboarding] unexpected error', error);
    return { error: 'An unexpected error occurred' };
  }

  revalidatePath('/dashboard');
  return wantsToTeach ? { ok: true, pendingApproval: true } : { ok: true };
}
