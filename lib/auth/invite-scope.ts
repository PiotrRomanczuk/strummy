import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import {
  canActOnStudent,
  getTeacherStudentIds,
  type StudentActor,
} from '@/lib/access/teacher-student-check';

type Client = SupabaseClient<Database>;

/** One answer for every out-of-scope invite: it says nothing about the profile. */
export const INVITE_OUT_OF_SCOPE = 'Unauthorized: You can only invite your own students';

/**
 * Whether `actor` may send an invite to the profile `targetId`: admins always;
 * a teacher only for a student they teach (`canActOnStudent`) or the parent
 * linked to one (`profiles.parent_id`, set by `inviteParent`).
 *
 * `client` is the caller's own client (the relation is asked of the database).
 * The parent lookup uses `admin`, restricted to the teacher's own students, so
 * it reads nothing outside the caller's scope. Errors fail closed.
 */
export async function mayInviteProfile(
  client: Client,
  admin: Client,
  actor: StudentActor,
  targetId: string
): Promise<boolean> {
  if (actor.isAdmin) return true;
  if (!actor.profileId) return false;
  if (await canActOnStudent(client, actor, targetId)) return true;

  const studentIds = await getTeacherStudentIds(client, actor.profileId);
  if (studentIds.length === 0) return false;
  const { data, error } = await admin
    .from('profiles')
    .select('id')
    .in('id', studentIds)
    .eq('parent_id', targetId)
    .limit(1);
  if (error) return false;
  return (data ?? []).length > 0;
}

/** The caller's profile, as the invite actions need it. */
export type InviterProfile = { id: string | null; is_admin: boolean | null };

/** The caller (auth id) must be an admin or a teacher; returns their profile. */
export async function requireInviter(client: Client, authUserId: string): Promise<InviterProfile> {
  const { data } = await client
    .from('profiles')
    .select('id, is_admin, is_teacher')
    .eq('user_id', authUserId)
    .single();
  if (!data?.is_admin && !data?.is_teacher) {
    throw new Error('Unauthorized: Only admins and teachers can send invites');
  }
  return { id: data.id ?? null, is_admin: data.is_admin ?? null };
}

/** Throws {@link INVITE_OUT_OF_SCOPE} unless {@link mayInviteProfile} allows it. */
export async function requireInviteScope(
  client: Client,
  admin: Client,
  caller: InviterProfile,
  targetId: string
): Promise<void> {
  const actor = { profileId: caller.id, isAdmin: Boolean(caller.is_admin) };
  if (!(await mayInviteProfile(client, admin, actor, targetId))) {
    throw new Error(INVITE_OUT_OF_SCOPE);
  }
}
