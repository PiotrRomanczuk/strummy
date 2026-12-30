import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createLogger } from '@/lib/logger';

const log = createLogger('lesson-access');

/** Who is looking at a lesson. `profileId` is `profiles.id`, never the auth id. */
export type LessonViewer = {
  profileId?: string | null;
  isAdmin: boolean;
  isTeacher: boolean | null | undefined;
};

/** The two people a lesson belongs to, as profile ids. */
export type LessonParties = { teacherId: string; studentId: string };

/**
 * Admin, the lesson's own teacher, or the student the lesson is with.
 *
 * The RLS policies on `lessons` say the same (ADR-0001: the database is the
 * boundary). This is the second layer the pages and actions check on their own,
 * so a policy change cannot silently open a lesson to another teacher.
 */
export function canViewLesson(viewer: LessonViewer, lesson: LessonParties): boolean {
  if (viewer.isAdmin) return true;
  if (!viewer.profileId) return false;
  return canEditLesson(viewer, lesson) || lesson.studentId === viewer.profileId;
}

/** Admin, or the teacher who gives this lesson. A student never edits a lesson. */
export function canEditLesson(viewer: LessonViewer, lesson: Pick<LessonParties, 'teacherId'>) {
  if (viewer.isAdmin) return true;
  return !!viewer.isTeacher && !!viewer.profileId && lesson.teacherId === viewer.profileId;
}

/**
 * Teacher and student of a lesson the caller's client can see, or null when the
 * lesson does not exist, is deleted, is hidden by RLS, or the read failed
 * (fails closed: every caller treats null as "not found").
 */
export async function loadLessonParties(
  client: SupabaseClient<Database>,
  lessonId: string
): Promise<LessonParties | null> {
  const { data, error } = await client
    .from('lessons')
    .select('teacher_id, student_id')
    .eq('id', lessonId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    log.error('lesson owner lookup failed', { error: error.message });
    return null;
  }
  if (!data) return null;
  return { teacherId: data.teacher_id, studentId: data.student_id };
}

/** The lesson's people when `viewer` may change it, else null (not theirs or not found). */
export async function loadEditableLesson(
  client: SupabaseClient<Database>,
  viewer: LessonViewer,
  lessonId: string
): Promise<LessonParties | null> {
  const parties = await loadLessonParties(client, lessonId);
  return parties && canEditLesson(viewer, parties) ? parties : null;
}

/** Whether `viewer` may change the lesson: it exists for them and they own it. */
export async function lessonEditableBy(
  client: SupabaseClient<Database>,
  viewer: LessonViewer,
  lessonId: string
): Promise<boolean> {
  return (await loadEditableLesson(client, viewer, lessonId)) !== null;
}
