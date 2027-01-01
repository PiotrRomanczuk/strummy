import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';

const log = createLogger('theory-progress');

/** One row of `theory_course_outline`: a published chapter with the caller's state. */
export interface TheoryOutlineRow {
  lesson_id: string;
  title: string;
  excerpt: string | null;
  sort_order: number;
  is_open: boolean;
  has_row: boolean;
  completed_at: string | null;
}

export interface TheoryProgressRow {
  lesson_id: string;
  profile_id: string;
  opened_by: string | null;
  completed_at: string | null;
}

/**
 * Every published chapter of a course granted to the signed-in student, locked
 * ones included (title only). Empty when the course is not granted to them.
 */
export async function getCourseOutline(courseId: string): Promise<TheoryOutlineRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_course_outline', { p_course_id: courseId });
  if (error) {
    log.error('course outline failed', { code: error.code });
    return [];
  }
  return data ?? [];
}

/** Progress rows of the given chapters, as RLS lets the caller see them (author: their students'). */
export async function getProgressRows(lessonIds: string[]): Promise<TheoryProgressRow[]> {
  if (lessonIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('theoretical_lesson_progress')
    .select('lesson_id, profile_id, opened_by, completed_at')
    .in('lesson_id', lessonIds);
  if (error) {
    log.error('progress rows failed', { code: error.code });
    return [];
  }
  return data ?? [];
}
