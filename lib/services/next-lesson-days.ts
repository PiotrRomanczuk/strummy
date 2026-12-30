import 'server-only';

import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

import { nextLessonDays } from './next-lesson-days.helpers';

const log = createLogger('next-lesson-days');

/**
 * The day of the next scheduled lesson, by student id, for the homework form's
 * due date. Only lessons the caller may read (RLS). A failed read gives no
 * suggestion, the form still opens.
 */
export async function getNextLessonDays(openedLessonId?: string): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lessons')
    .select('id, student_id, scheduled_at')
    .eq('status', 'SCHEDULED')
    .is('deleted_at', null)
    .gt('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true });
  if (error) {
    log.warn('next lessons could not be read', { error: error.message });
    return {};
  }
  return nextLessonDays(data ?? [], openedLessonId);
}
