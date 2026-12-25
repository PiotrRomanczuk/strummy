import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';

/** A student who paid and has no account yet. */
export type StudentToInvite = { studentId: string };

/**
 * Students of this teacher who paid and still have no account. Paying for the first
 * lesson sends the invitation by itself (owner decision 2026-12-06, replaces "invite after
 * the first lesson" of 2026-10-16), so whoever is here was not reached: the mail failed,
 * or they bought a package without a first lesson. A student drops off the list the
 * moment an invitation is sent: sending it claims the shadow profile. A child is
 * never here: the account is the parent's.
 */
export async function getStudentsToInvite(teacherId: string): Promise<StudentToInvite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('package_purchases')
    .select(
      'student_id, student:profiles!package_purchases_student_id_fkey!inner(is_shadow, parent_id)'
    )
    .eq('teacher_id', teacherId)
    .eq('status', 'paid')
    .eq('student.is_shadow', true)
    .is('student.parent_id', null);

  if (error) {
    logger.warn('[teacher-dashboard] students-to-invite error', { error: error.message });
    return [];
  }
  return [...new Set((data ?? []).map((row) => row.student_id))].map((studentId) => ({
    studentId,
  }));
}
