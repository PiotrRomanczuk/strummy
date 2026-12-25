import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import type { QuizDay } from './chord-quiz-progress.helpers';

/**
 * Every day the student played, newest first. Grouped by the database: the API
 * returns at most 1000 rows, which is a thousand days here but only a few weeks
 * of answers.
 */
export async function getChordQuizDays(studentId: string): Promise<QuizDay[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('chord_quiz_days', { p_student_id: studentId });
  if (error) logger.warn('[chord-quiz-days] days error', { error: error.message });
  return (data ?? []) as QuizDay[];
}
