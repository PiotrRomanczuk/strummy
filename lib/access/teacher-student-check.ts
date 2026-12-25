import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createLogger } from '@/lib/logger';

const log = createLogger('teacher-student-check');

type Client = SupabaseClient<Database>;

/** Who is acting: a profile id plus whether that profile is an admin. */
export type StudentActor = { profileId: string | null; isAdmin: boolean };

/**
 * The one definition of the teacher–student relation in app code. It does not
 * compute the relation itself, it asks the database, so it says exactly what
 * the RLS policies say (migration 20261203130000_teacher_student_links.sql):
 *
 * - "teaches" = an active row (`ended_at is null`) in `teacher_student_links`,
 *   i.e. `public.teacher_teaches_student(teacher, student)`. Lessons are not a
 *   second source: an ended link stays ended even when old lessons exist, and
 *   a teacher's lesson never creates or reopens one (only an admin's does).
 * - `teacher_teaches_student` is SECURITY DEFINER and executable by
 *   authenticated and service_role, so the answer is the same on the caller's
 *   client and on the admin client.
 * - `teacher_students` is the view of exactly those active rows. A caller's
 *   client sees only their own pairs (RLS); the admin client sees all of them.
 *
 * Errors fail closed: a lookup that errors answers "no" / no students.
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

/**
 * Ids of the students the teacher (PROFILE id) teaches right now — the set
 * form of {@link teachesStudent}, read from the `teacher_students` view.
 * Pass the teacher's own client or the admin client.
 */
export async function getTeacherStudentIds(
  client: Client,
  teacherProfileId: string
): Promise<string[]> {
  const { data } = await client
    .from('teacher_students')
    .select('student_id')
    .eq('teacher_id', teacherProfileId);
  const ids = (data ?? []).map((row) => row.student_id);
  return Array.from(new Set(ids.filter((id): id is string => Boolean(id))));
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
 * The lesson-insert rule, `is_admin() or may_teach_student(student)` as in the
 * lessons insert policy (migration 20261223160000): admins always, a teacher
 * only for a student they have an active link with. A student without an
 * active link is assigned to a teacher by an admin, never by a first lesson.
 * `public.may_teach_student()` keys on `current_profile_id()`, so it cannot be
 * asked on behalf of an API-key caller; this asks the same question for the
 * given actor. Pass the admin client or the caller's own.
 */
export async function mayTeachStudentAs(
  client: Client,
  actor: StudentActor,
  studentId: string
): Promise<boolean> {
  return canActOnStudent(client, actor, studentId);
}
