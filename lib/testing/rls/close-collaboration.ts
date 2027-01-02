import type { SupabaseClient } from '@supabase/supabase-js';
import { updateRow } from './seedRow';

/**
 * Ends the active collaboration of a teacher and a student (profile ids) and
 * returns the function that takes it up again. Throws when there is none.
 *
 * The table refuses an end before the start, and the start is the database's
 * own time. `new Date()` is another clock, which can be behind: the end is set
 * to the start itself. Access asks only whether there is an end; the admin's card shows its day.
 */
export async function closeCollaboration(
  service: SupabaseClient,
  teacherId: string,
  studentId: string
): Promise<() => Promise<void>> {
  const { data: link, error } = await service
    .from('teacher_student_links')
    .select('id, created_at')
    .match({ teacher_id: teacherId, student_id: studentId })
    .is('ended_at', null)
    .single();
  if (error) throw new Error(`no active collaboration to end: ${error.message}`);
  const setEnd = (ended_at: string | null) =>
    updateRow(service, 'teacher_student_links', link.id, { ended_at });
  await setEnd(link.created_at);
  return () => setEnd(null);
}
