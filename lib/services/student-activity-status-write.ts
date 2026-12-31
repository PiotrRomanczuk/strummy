/**
 * Writes one status transition and its `user_history` entry. Part of
 * `student-activity-service.ts`; cron only, hence the service-role client.
 */

import 'server-only';

import type { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';
import type { Database } from '@/types/database.types';

type SupabaseClient = ReturnType<typeof createAdminClient>;
// profiles.student_status is a 2-value Postgres enum — keep the TS type in
// lockstep so a bad value is a compile error, not a runtime constraint failure.
type StudentStatus = Database['public']['Enums']['student_status'];

export interface StatusWrite {
  /** False when the write failed, or somebody changed the status after it was read. */
  changed: boolean;
  /** A write was refused: the status itself or its history entry. */
  failed: boolean;
}

export async function updateStudentStatus(
  supabase: SupabaseClient,
  { id: studentId, student_status: previousStatus }: { id: string; student_status: StudentStatus },
  newStatus: StudentStatus,
  context: { hasRecentLesson: boolean; hasFutureLesson: boolean }
): Promise<StatusWrite> {
  // Update student_status
  const { data: changed, error: updateError } = await supabase
    .from('profiles')
    .update({
      student_status: newStatus,
      status_changed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', studentId)
    .eq('student_status', previousStatus)
    .select('id');

  if (updateError) {
    logger.error(`Failed to update student ${studentId}:`, updateError);
    return { changed: false, failed: true };
  }
  if (!changed?.length) return { changed: false, failed: false };

  // Log to user_history
  const { error: historyError } = await supabase.from('user_history').insert({
    profile_id: studentId,
    changed_by: null, // System-initiated change
    change_type: 'status_changed',
    previous_data: { student_status: previousStatus },
    new_data: { student_status: newStatus },
    notes:
      `Automatic status update: ${previousStatus} → ${newStatus}. ` +
      `Recent lesson (28d): ${context.hasRecentLesson}. ` +
      `Future lesson scheduled: ${context.hasFutureLesson}.`,
  });

  if (historyError) {
    logger.error(`Failed to log history for student ${studentId}:`, historyError);
  }
  return { changed: true, failed: Boolean(historyError) };
}
