import 'server-only';
import type { User } from '@supabase/supabase-js';
import { z } from 'zod';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createLogger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';

const log = createLogger('auth-account');

export type AccountRole = 'admin' | 'teacher' | 'student' | 'parent';

export interface AccountProfile {
  id: string;
  fullName: string | null;
  email: string | null;
  inviteEmail: string | null;
  roles: AccountRole[];
}

export type AuthAccountResult =
  | { status: 'signed-out' }
  | { status: 'forbidden' }
  | { status: 'not-found' }
  /** The profile exists, but nobody has claimed it yet. */
  | { status: 'no-account'; profile: AccountProfile }
  | { status: 'unavailable'; profile: AccountProfile }
  | { status: 'ok'; profile: AccountProfile; account: User };

/**
 * The sign-in account behind a profile, exactly as the auth server returns it.
 * Admins only.
 *
 * Reads through `auth.admin.getUserById`, never `auth.users` directly: the API
 * leaves out the password hash and every one-time token, the table does not.
 * The service-role client is needed because no session client can read another
 * person's account; the role is checked here, before it is created.
 */
export async function getAuthAccount(profileId: string): Promise<AuthAccountResult> {
  const { user, isAdmin } = await getUserWithRolesSSR();
  if (!user) return { status: 'signed-out' };
  if (!isAdmin) return { status: 'forbidden' };
  if (!z.string().uuid().safeParse(profileId).success) return { status: 'not-found' };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('profiles')
    .select(
      'id, user_id, full_name, email, invite_email, is_admin, is_teacher, is_student, is_parent'
    )
    .eq('id', profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the profile: ${error.code}`);
  if (!data) return { status: 'not-found' };

  const profile: AccountProfile = {
    id: data.id,
    fullName: data.full_name,
    email: data.email,
    inviteEmail: data.invite_email,
    roles: (['admin', 'teacher', 'student', 'parent'] as const).filter(
      (role) => data[`is_${role}`]
    ),
  };
  if (!data.user_id) return { status: 'no-account', profile };

  const { data: found, error: authError } = await admin.auth.admin.getUserById(data.user_id);
  if (authError || !found.user) {
    log.error('Could not read an account from the auth server', authError, { profileId });
    return { status: 'unavailable', profile };
  }
  return { status: 'ok', profile, account: found.user };
}
