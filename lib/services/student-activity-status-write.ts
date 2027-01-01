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
  /** The write was refused: neither the status nor its history entry is stored. */
  failed: boolean;
}

export async function updateStudentStatus(
  supabase: SupabaseClient,
  { id: studentId, student_status: previousStatus }: { id: string; student_status: StudentStatus },
  newStatus: StudentStatus,
  context: { hasRecentLesson: boolean; hasFutureLesson: boolean }
): Promise<StatusWrite> {
  // One transaction: the status and its history entry are stored together or not at all.
  const { data: changed, error } = await supabase.rpc('set_student_status_with_history', {
    p_student_id: studentId,
    p_from: previousStatus,
    p_to: newStatus,
    p_notes:
      `Automatic status update: ${previousStatus} → ${newStatus}. ` +
      `Recent lesson (28d): ${context.hasRecentLesson}. ` +
      `Future lesson scheduled: ${context.hasFutureLesson}.`,
  });

  if (error) {
    logger.error(`Failed to update student ${studentId}:`, error);
    return { changed: false, failed: true };
  }
  return { changed, failed: false };
}
