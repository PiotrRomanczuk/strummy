import 'server-only';
import { cache } from 'react';
import type { SessionUser } from '@/lib/auth/session-user';
import { createAdminClient } from '@/lib/supabase/admin';

export type Role = 'admin' | 'teacher' | 'student';

export type Roles = {
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
};

export type Flags = {
  isParent: boolean;
  isDevelopment: boolean;
};

export type AuthedProfile = {
  user: SessionUser;
  /**
   * `profiles.id` — the value every domain FK is in (lessons.student_id,
   * student_repertoire.student_id, assignments.teacher_id, …). Exposed
   * because its absence is what made `user.id` the only easy thing to reach
   * for, and `user.id` is an AUTH id: post-S2 the two differ, so filtering a
   * profile-id column by it silently returns nothing.
   */
  profileId: string;
  roles: Roles;
  flags: Flags;
  /**
   * False once an admin deactivated the person ({@link isActiveProfile}). The
   * gates (`withApiAuth`, `getUserWithRolesSSR`, and through it the action
   * gate) refuse such a caller, so an access token issued before the
   * deactivation stops working at once instead of when it expires.
   */
  isActive: boolean;
};

type ProfileRow = {
  id: string;
  is_admin: boolean | null;
  is_teacher: boolean | null;
  is_student: boolean | null;
  is_parent: boolean | null;
  is_development: boolean | null;
  is_active: boolean | null;
  deleted_at: string | null;
};

/**
 * The one definition of "this profile may still act": not deactivated
 * (`is_active`) and not soft-deleted (`deleted_at`). Deactivation sets both,
 * reactivation clears both. `is_active` is NOT NULL in the database, so only
 * an explicit `false` reads as deactivated.
 */
export function isActiveProfile(row: {
  is_active?: boolean | null;
  deleted_at?: string | null;
}): boolean {
  return row.is_active !== false && !row.deleted_at;
}

// Uses the service-role client so the lookup works for Bearer-authenticated
// requests (cookie-only server client returns null because the bearer JWT
// context never reaches it). RLS bypass is safe here — authUserId comes from a
// Supabase-validated JWT in authenticateRequest, and we only read public
// role flags that are otherwise visible to the user themselves under RLS.
//
// Matches on `user_id`, NOT `id`. Those were interchangeable until migration
// 20260727110000 ("S2"), which made `handle_new_user` mint the profile with
// `id = gen_random_uuid()` and link it to the account through `user_id`. This
// lookup kept comparing the auth id against the PROFILE id, so every account
// created after that migration resolved to null: no roles, and the dashboard's
// role gate bounced them to /onboarding permanently. Accounts predating S2 are
// unaffected either way — their `user_id` equals their `id`.
// `null` means exactly "this account has no profile row" — the one case the
// dashboard layout may translate into an /onboarding redirect. A failed query
// must NOT collapse into that null: a transient PostgREST/network error would
// silently bounce a fully-authenticated user to onboarding (and withApiAuth
// would 403 them). Infra errors throw instead, so pages hit the error
// boundary and API routes 500 — loud, retryable, and honest.
const fetchProfileRow = cache(
  async (authUserId: string, forceRemote: boolean): Promise<ProfileRow | null> => {
    const supabase = createAdminClient({ forceRemote });
    const { data, error } = await supabase
      .from('profiles')
      .select(
        'id, is_admin, is_teacher, is_student, is_parent, is_development, is_active, deleted_at'
      )
      .eq('user_id', authUserId)
      .maybeSingle();
    if (error) {
      throw new Error(`[loadAuthedProfile] profile lookup failed: ${error.message}`);
    }
    return (data as ProfileRow | null) ?? null;
  }
);

export async function loadAuthedProfile(
  user: SessionUser,
  options: { forceRemote?: boolean } = {}
): Promise<AuthedProfile | null> {
  const row = await fetchProfileRow(user.id, options.forceRemote ?? false);
  if (!row) return null;
  return {
    user,
    profileId: row.id,
    roles: {
      isAdmin: row.is_admin ?? false,
      isTeacher: row.is_teacher ?? false,
      isStudent: row.is_student ?? false,
    },
    flags: {
      isParent: row.is_parent ?? false,
      isDevelopment: row.is_development ?? false,
    },
    isActive: isActiveProfile(row),
  };
}

export const ROLE_TO_ROLES_KEY: Record<Role, keyof Roles> = {
  admin: 'isAdmin',
  teacher: 'isTeacher',
  student: 'isStudent',
};

export function hasRole(roles: Roles, role: Role): boolean {
  return roles[ROLE_TO_ROLES_KEY[role]];
}
