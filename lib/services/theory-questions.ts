import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';

const log = createLogger('theory-questions');

/** A student's question under a chapter, with the teacher's answer once there is one. */
export interface TheoryQuestionRow {
  id: string;
  lesson_id: string;
  profile_id: string;
  body: string;
  answer: string | null;
  answered_at: string | null;
  created_at: string;
}

/** The same row as the course author sees it: with the name of who asked. */
export interface TheoryCourseQuestionRow extends TheoryQuestionRow {
  student: { full_name: string | null } | null;
}

const COLUMNS = 'id, lesson_id, profile_id, body, answer, answered_at, created_at';

/**
 * Questions under one chapter, oldest first, as RLS lets the caller see them:
 * a student gets their own, the course author everybody's.
 */
export async function getLessonQuestions(lessonId: string): Promise<TheoryQuestionRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('theoretical_lesson_questions')
    .select(COLUMNS)
    .eq('lesson_id', lessonId)
    .order('created_at', { ascending: true });
  if (error) {
    log.error('lesson questions failed', { code: error.code });
    return [];
  }
  return data ?? [];
}

/** Questions under the given chapters with who asked, newest first (course author, admin). */
export async function getCourseQuestions(lessonIds: string[]): Promise<TheoryCourseQuestionRow[]> {
  if (lessonIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('theoretical_lesson_questions')
    .select(`${COLUMNS}, student:profiles!theoretical_lesson_questions_profile_id_fkey(full_name)`)
    .in('lesson_id', lessonIds)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    log.error('course questions failed', { code: error.code });
    return [];
  }
  // The embed is one profile; the client types it as a list.
  return (data ?? []) as unknown as TheoryCourseQuestionRow[];
}
