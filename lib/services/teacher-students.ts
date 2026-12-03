import { SupabaseClient } from '@supabase/supabase-js';

/**
 * "Own student" = an active row in `teacher_student_links` (migration
 * 20261203130000). The `teacher_students` view lists exactly those rows. A
 * link exists from the moment a teacher adds the student or gives them a first
 * lesson, until the collaboration is ended — lessons are no longer required.
 */

/** IDs of the students the given teacher (PROFILE id) teaches right now. */
export async function getTeacherStudentIds(
  supabase: SupabaseClient,
  teacherId: string
): Promise<string[]> {
  const { data } = await supabase
    .from('teacher_students')
    .select('student_id')
    .eq('teacher_id', teacherId);
  return Array.from(new Set((data ?? []).map((r: { student_id: string }) => r.student_id)));
}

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
    .update({ ended_at: new Date().toISOString() })
    .eq('teacher_id', teacherId)
    .eq('student_id', studentId)
    .is('ended_at', null)
    .select('id');
  if (error) return { ended: 0, error: error.message };
  return { ended: data?.length ?? 0, error: null };
}

/** Whether the teacher has an active link with the student (caller's client, RLS-bound). */
export async function hasActiveTeacherStudentLink(
  supabase: SupabaseClient,
  teacherId: string,
  studentId: string
): Promise<boolean> {
  const { data } = await supabase
    .from('teacher_students')
    .select('student_id')
    .eq('teacher_id', teacherId)
    .eq('student_id', studentId)
    .maybeSingle();
  return Boolean(data);
}
