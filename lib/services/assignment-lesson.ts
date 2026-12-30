import 'server-only';

import { loadEditableLesson, type LessonViewer } from '@/lib/access/lesson-access';
import { createClient } from '@/lib/supabase/server';
import { UUIDPattern } from '@/schemas/CommonSchema';

/**
 * The lesson the homework form was opened from (`?lessonId=`), or undefined
 * when the id is not one the viewer may add homework to.
 */
export async function getAssignmentLesson(
  viewer: LessonViewer,
  lessonId: string | undefined
): Promise<{ id: string; studentId: string } | undefined> {
  if (!lessonId || !UUIDPattern.safeParse(lessonId).success) return undefined;
  const lesson = await loadEditableLesson(await createClient(), viewer, lessonId);
  return lesson ? { id: lessonId, studentId: lesson.studentId } : undefined;
}
