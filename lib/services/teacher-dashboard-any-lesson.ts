import 'server-only';

import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

/**
 * Whether the teacher has a lesson of any date and status; the first steps are
 * shown until the first one. When it cannot be read the answer is yes: a
 * teacher with a full book must not be greeted as a new one.
 */
export async function hasTeacherAnyLesson(teacherId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lessons')
    .select('id')
    .eq('teacher_id', teacherId)
    .is('deleted_at', null)
    .limit(1);
  if (error) {
    logger.warn('[teacher-dashboard-any-lesson] read failed', {
      error: error.message,
      code: error.code,
    });
    return true;
  }
  return data.length > 0;
}
