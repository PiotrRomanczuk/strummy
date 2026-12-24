import 'server-only';
import { mayTeachStudentAs } from '@/lib/access/teacher-student-check';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * API routes for transcript drafts accept `Bearer gcrm_…` keys, which carry no
 * Supabase session — the cookie client would see nothing under RLS. So, like
 * /api/transcripts/ingest, they use the admin client, and this check stands in
 * for the lessons policies: admin, or the teacher who owns the lesson. To
 * change anything the teacher must also teach the student now, as for every
 * other edit of a lesson (`lessons_update_teacher`); reading an old lesson
 * stays open to them.
 */

type Actor = { profileId: string; roles: { isAdmin: boolean; isTeacher: boolean } };

export type ManagedLessonAccess =
  | { ok: true; supabase: ReturnType<typeof createAdminClient> }
  | { ok: false; status: 403 | 404; error: string };

/** The summary card shows it in the reader's language (lesson-summary-error.helpers.ts). */
const COLLABORATION_ENDED = 'This collaboration has ended';

export async function managedLessonClient(
  lessonId: string,
  actor: Actor,
  { isReadOnly = false }: { isReadOnly?: boolean } = {}
): Promise<ManagedLessonAccess> {
  if (!actor.roles.isAdmin && !actor.roles.isTeacher) {
    return { ok: false, status: 403, error: 'Forbidden' };
  }
  const supabase = createAdminClient();
  const { data: lesson } = await supabase
    .from('lessons')
    .select('teacher_id, student_id')
    .eq('id', lessonId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!lesson) return { ok: false, status: 404, error: 'Lesson not found' };
  if (!actor.roles.isAdmin && lesson.teacher_id !== actor.profileId) {
    // Same answer as a missing lesson: do not confirm other teachers' lesson ids.
    return { ok: false, status: 404, error: 'Lesson not found' };
  }
  const teacher = { profileId: actor.profileId, isAdmin: actor.roles.isAdmin };
  if (!isReadOnly && !(await mayTeachStudentAs(supabase, teacher, lesson.student_id))) {
    return { ok: false, status: 403, error: COLLABORATION_ENDED };
  }
  return { ok: true, supabase };
}
