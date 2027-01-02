import type { SupabaseClient } from '@supabase/supabase-js';

import { logger } from '@/lib/logger';

/** What an edit may change and others follow: the calendar (status) and the student's mail. */
export interface LessonBefore {
  status: string;
  scheduled_at: string;
  student_id: string;
}

/**
 * The lesson before an edit, so that restoring a cancelled lesson can be told
 * from saving a scheduled one, and a moved lesson from one saved at the same
 * time. Undefined when it cannot be read.
 */
export async function lessonBefore(
  supabase: SupabaseClient,
  lessonId: string
): Promise<LessonBefore | undefined> {
  const { data, error } = await supabase
    .from('lessons')
    .select('status, scheduled_at, student_id')
    .eq('id', lessonId)
    .single();
  if (error)
    logger.error('Failed to read the lesson before an edit', { lessonId, code: error.code });
  return data ?? undefined;
}
