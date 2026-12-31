import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { loadLessonParties, type LessonParties } from '@/lib/access/lesson-access';

/**
 * Why homework of this teacher and student may not point at the lesson, or
 * null when it is a live lesson of exactly that pair. A deleted lesson reads
 * as not found.
 */
export async function lessonLinkRefusal(
  client: SupabaseClient<Database>,
  lessonId: string,
  pair: LessonParties
): Promise<string | null> {
  const lesson = await loadLessonParties(client, lessonId);
  if (!lesson) return 'Lesson not found';
  const isSamePair = lesson.teacherId === pair.teacherId && lesson.studentId === pair.studentId;
  return isSamePair ? null : 'Lesson does not match specified teacher and student';
}
