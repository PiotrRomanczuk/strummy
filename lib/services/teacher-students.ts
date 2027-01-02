import { SupabaseClient } from '@supabase/supabase-js';
import { getTeacherStudentIds, teachesStudent } from '@/lib/access/teacher-student-check';

/**
 * "Own student" = an active row in `teacher_student_links` (migration
 * 20261203130000). A link exists from the moment a teacher adds a new student
 * (or an admin assigns one, also through an admin's lesson) until the
 * collaboration is ended; a teacher's lesson never creates one (20261223160000). Reading the relation lives in one place,
 * `lib/access/teacher-student-check.ts`; this module writes it.
 */

/** IDs of the students the given teacher (PROFILE id) teaches right now. */
export { getTeacherStudentIds };

/**
 * Make `teacherId` teach `studentId` (no-op when already linked). Needs the
 * service-role client: links are written by the database and the server only.
 * Use it where a student is created without a lesson and without the teacher's
 * own client (the DB triggers cover lessons and teacher-inserted profiles).
 */
export async function linkStudentToTeacher(
  admin: SupabaseClient,
  teacherId: string,
  studentId: string
): Promise<{ error: string | null }> {
  const { error } = await admin.rpc('ensure_teacher_student_link', {
    p_teacher_id: teacherId,
    p_student_id: studentId,
    p_source: 'created',
  });
  return { error: error?.message ?? null };
}

/**
 * End the active collaboration between a teacher and a student (sets
 * `ended_at`). Run with the caller's client: RLS lets a teacher end only
 * their own links, an admin any. Returns how many links were ended.
 */
export async function endTeacherStudentLink(
  supabase: SupabaseClient,
  teacherId: string,
  studentId: string
): Promise<{ ended: number; error: string | null }> {
  const { data, error } = await supabase
    .from('teacher_student_links')
    // The database's own time: it set the start and refuses an end before it, and this
    // server's clock may be behind.
    .update({ ended_at: 'now' })
    .eq('teacher_id', teacherId)
    .eq('student_id', studentId)
    .is('ended_at', null)
    .select('id');
  if (error) return { ended: 0, error: error.message };
  return { ended: data?.length ?? 0, error: null };
}

/** Whether the teacher has an active link with the student (`teacher_teaches_student`). */
export async function hasActiveTeacherStudentLink(
  supabase: SupabaseClient,
  teacherId: string,
  studentId: string
): Promise<boolean> {
  return teachesStudent(supabase, teacherId, studentId);
}
