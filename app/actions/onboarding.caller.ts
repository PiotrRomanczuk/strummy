import 'server-only';
import { getSessionUser } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  ACTION_UNAUTHORIZED,
  authorizeAction,
  type ActionAuthResult,
  type ActionCaller,
} from '@/lib/auth/action-auth';
import { logger } from '@/lib/logger';

/**
 * Create the `profiles` row for an authenticated user that has none.
 *
 * Mirrors what `trigger_handle_new_user` writes on sign-up, so a row healed
 * here is indistinguishable from one created normally. Returns the new profile
 * id, or null if the insert failed (the caller reports the generic error).
 */
async function createMissingProfile(user: ActionCaller['user']): Promise<string | null> {
  logger.warn('[onboarding] no profile row for authenticated user — creating one', {
    userId: user.id,
  });

  const { data, error } = await createAdminClient()
    .from('profiles')
    .insert({
      user_id: user.id,
      email: user.email ?? '',
      first_name: (user.metadata.first_name as string) || '',
      last_name: (user.metadata.last_name as string) || '',
    })
    .select('id')
    .single();

  if (error || !data) {
    logger.error('[onboarding] could not create missing profile', error);
    return null;
  }
  return data.id;
}

/**
 * Who is onboarding? The shared gate answers for every account with a profile.
 * A signed-in user with NO profile row is the one case the gate refuses as
 * unauthorized but onboarding must still serve: the dashboard sends such an
 * account here, and refusing it would leave it in a redirect loop (the
 * 2026-08-17 demo cohort). It gets a profile and no roles.
 */
export async function resolveOnboardingCaller(): Promise<ActionAuthResult> {
  // `allowsVisitors`: an account without a profile is expected here, not a refusal to log.
  const auth = await authorizeAction({
    name: 'resolveOnboardingCaller',
    write: true,
    allowsVisitors: true,
  });
  if ('caller' in auth || auth.error !== ACTION_UNAUTHORIZED) return auth;

  const user = await getSessionUser();
  if (!user) return auth;

  const profileId = await createMissingProfile(user);
  if (!profileId) return { error: 'Failed to update profile' };
  return {
    caller: {
      user,
      profileId,
      isAdmin: false,
      isTeacher: false,
      isStudent: false,
      isParent: false,
      isDevelopment: false,
    },
  };
}
