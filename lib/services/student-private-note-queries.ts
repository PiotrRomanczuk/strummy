import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

/**
 * The teacher's "Goals / notes" for a student (student_private_notes, staff
 * only by RLS, #1096). The add/edit form wrote it but the student card never
 * showed it (#3744). A student or parent reading the card gets null.
 */
export async function getStudentPrivateNote(studentId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('student_private_notes')
    .select('notes')
    .eq('profile_id', studentId)
    .maybeSingle();
  if (error) {
    logger.warn('[student-private-note] read failed', { error: error.message });
    return null;
  }
  const note = data?.notes?.trim();
  return note ? note : null;
}
