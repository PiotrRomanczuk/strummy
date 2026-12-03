import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createLogger } from '@/lib/logger';

const log = createLogger('teacher-student-check');

type Client = SupabaseClient<Database>;

/** Who is acting: a profile id plus whether that profile is an admin. */
export type StudentActor = { profileId: string | null; isAdmin: boolean };

/**
 * Pre-write gate for paths that run on the service role (API keys, ingest) or
 * want a readable 403 before RLS refuses. It does not define "own student":
 * it asks the database, so it follows whatever the database says — today a
 * non-deleted lesson together, after PR #1258 an active `teacher_student_links`
 * row (that PR replaces both objects in place with the same signatures).
 *
 * - `teacher_teaches_student(teacher, student)` — SECURITY DEFINER, granted to
 *   authenticated and service_role, so it works on the caller's client and on
 *   the admin client alike.
 * - `teacher_students` — the view of every teacher↔student pair; read only with
 *   the admin client (RLS hides other teachers' rows from a caller).
 *
 * Errors fail closed: a lookup that errors answers "no".
 */
export async function teachesStudent(
  client: Client,
  teacherProfileId: string,
  studentId: string
): Promise<boolean> {
  const { data, error } = await client.rpc('teacher_teaches_student', {
    _teacher_id: teacherProfileId,
    _student_id: studentId,
  });
  if (error) {
    log.error('teacher_teaches_student failed', { error: error.message });
    return false;
  }
  return data === true;
}

/** True when no teacher teaches this student yet. Needs the admin client. */
async function isUntaught(admin: Client, studentId: string): Promise<boolean> {
  const { data, error } = await admin
    .from('teacher_students')
    .select('teacher_id')
    .eq('student_id', studentId)
    .limit(1);
  if (error) {
    log.error('teacher_students lookup failed', { error: error.message });
    return false;
  }
  return (data ?? []).length === 0;
}

/**
 * The read/assign rule: admins always; anyone else only for a student they
 * teach. Used for assignments, parent links and other data about the student.
 */
export async function canActOnStudent(
  client: Client,
  actor: StudentActor,
  studentId: string
): Promise<boolean> {
  if (actor.isAdmin) return true;
  if (!actor.profileId) return false;
  return teachesStudent(client, actor.profileId, studentId);
}

/**
 * The lesson-insert rule, the same two halves as `public.may_teach_student()`
 * (which keys on `current_profile_id()` and so cannot be asked on behalf of an
 * API-key caller): admins always; a teacher for a student they already teach
 * or that nobody teaches yet (a new student's first lesson). Needs the admin
 * client for the "nobody" half.
 */
export async function mayTeachStudentAs(
  admin: Client,
  actor: StudentActor,
  studentId: string
): Promise<boolean> {
  if (actor.isAdmin) return true;
  if (!actor.profileId) return false;
  if (await teachesStudent(admin, actor.profileId, studentId)) return true;
  return isUntaught(admin, studentId);
}
