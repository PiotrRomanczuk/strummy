import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { canActOnStudent } from '@/lib/access/teacher-student-check';

type Client = SupabaseClient<Database>;

/** Who is looking: a profile id and the two staff roles. */
export type StudentViewer = { profileId: string | null; isAdmin: boolean; isTeacher: boolean };

/**
 * May this viewer read this student's data (card actions, lists)? Admins
 * always; a teacher only a student they teach now (`canActOnStudent`); anyone
 * else only themselves. An explicit check, not RLS alone: the card shows data
 * from several tables, and one permissive policy would be enough to leak it.
 */
export async function canReadStudent(
  client: Client,
  viewer: StudentViewer,
  studentId: string
): Promise<boolean> {
  if (viewer.isAdmin) return true;
  if (viewer.isTeacher) return canActOnStudent(client, viewer, studentId);
  return viewer.profileId !== null && viewer.profileId === studentId;
}

/**
 * What the student card page (`/dashboard/users/[id]`) does for this viewer:
 * - `show` — an admin, or the student's own teacher;
 * - `redirect` — a student opening their own card goes to `/dashboard`, where
 *   their own screens are (variant (b) of OpenProject #2835);
 * - `not-found` — everyone else, so a foreign id looks like a missing one.
 */
export async function studentCardAccess(
  client: Client,
  viewer: StudentViewer,
  studentId: string
): Promise<'show' | 'redirect' | 'not-found'> {
  if (viewer.isAdmin || viewer.isTeacher) {
    return (await canReadStudent(client, viewer, studentId)) ? 'show' : 'not-found';
  }
  return viewer.profileId === studentId ? 'redirect' : 'not-found';
}
