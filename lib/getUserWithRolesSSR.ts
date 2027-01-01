import { createClient } from '@/lib/supabase/server';
import { loadAuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { getServerForceRemote } from '@/lib/supabase/provider-preference';

/** What {@link getUserWithRolesSSR} answers when nobody is signed in. Shared, so frozen. */
export const SIGNED_OUT = Object.freeze({
  user: null,
  // Empty string, never `user.id`: a caller that filters a profile-id column
  // by an auth id gets zero rows rather than the wrong rows.
  profileId: '',
  isAdmin: false,
  isTeacher: false,
  isStudent: false,
  isParent: false,
  isDevelopment: false,
});

/**
 * Server Component / Server Action adapter for the auth seam.
 *
 * Resolves the cookie-bound user and loads their Profile via the shared loader
 * (`loadAuthedProfile`), which is memoized per request. Returns a flat shape
 * with the empty-roles default when there is no user or no Profile, so existing
 * callers that destructure `{ user, isAdmin, ... }` keep working. A deactivated
 * Profile answers as no user at all: a session issued before the deactivation
 * must not pass any check built on this (the action gate among them).
 *
 * For new code, prefer `loadAuthedProfile(user)` directly.
 */
export async function getUserWithRolesSSR() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return SIGNED_OUT;

  const forceRemote = await getServerForceRemote();
  const authed = await loadAuthedProfile(user, { forceRemote });
  if (!authed) {
    return { ...SIGNED_OUT, user };
  }
  if (!authed.isActive) return SIGNED_OUT;

  return {
    user: authed.user,
    profileId: authed.profileId,
    isAdmin: authed.roles.isAdmin,
    isTeacher: authed.roles.isTeacher,
    isStudent: authed.roles.isStudent,
    isParent: authed.flags.isParent,
    isDevelopment: authed.flags.isDevelopment,
  };
}
