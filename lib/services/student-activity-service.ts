/**
 * Student Activity Status Service
 *
 * Automatically manages student_status transitions based on lesson activity:
 * - active → archived: No completed lesson in 28 days + no future scheduled lessons
 * - archived → active: Has future scheduled lesson or recent completed lesson
 *
 * profiles.student_status is a 2-value Postgres enum: 'active' | 'archived'.
 */

// Cron-only service. Uses the service-role client deliberately: these
// functions run from the daily cron with no user session, so the
// RLS-scoped client resolves to `anon`, which cannot read or write
// profiles — every query silently returned 0 rows and the whole
// automatic status update was a no-op. Callers are cron routes only
// (app/api/cron/dispatcher, app/api/cron/update-student-status).
import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';
import type { Database } from '@/types/database.types';

type SupabaseClient = ReturnType<typeof createAdminClient>;
// profiles.student_status is a 2-value Postgres enum — keep the TS type in
// lockstep so a bad value is a compile error, not a runtime constraint failure.
type StudentStatus = Database['public']['Enums']['student_status'];

const INACTIVITY_DAYS = 28;

interface StatusUpdateResult {
  processed: number;
  activatedCount: number;
  deactivatedCount: number;
  activated: Array<{ id: string; email: string | null; full_name: string | null }>;
  deactivated: Array<{ id: string; email: string | null; full_name: string | null }>;
}

/**
 * Updates student activity status based on lesson activity
 * Called by daily cron job at 2 AM UTC, without arguments. The suite on a real
 * database passes a client that sees only its own students.
 */
export async function updateStudentActivityStatus(
  supabase: SupabaseClient = createAdminClient()
): Promise<StatusUpdateResult> {
  logger.info('updateStudentActivityStatus: start', {
    cutoffDays: INACTIVITY_DAYS,
  });

  const now = new Date();
  const cutoffDate = new Date(now);
  cutoffDate.setDate(cutoffDate.getDate() - INACTIVITY_DAYS);

  const result: StatusUpdateResult = {
    processed: 0,
    activatedCount: 0,
    deactivatedCount: 0,
    activated: [],
    deactivated: [],
  };

  // Get all students with 'active' or 'archived' status.
  // Note: profiles has no deleted_at column on prod (see #328) — the previous
  // .is('deleted_at', null) filter caused this query to throw silently and
  // the cron stopped flipping student_status months ago. Other tables that
  // do have deleted_at (lessons below) keep the filter.
  const { data: students, error: studentsError } = await supabase
    .from('profiles')
    .select('id, email, full_name, student_status')
    .eq('is_student', true)
    .in('student_status', ['active', 'archived']);

  if (studentsError) {
    logger.error('updateStudentActivityStatus: failed to fetch students', studentsError, {
      code: studentsError.code,
      details: studentsError.details,
      hint: studentsError.hint,
    });
    throw new Error(`Failed to fetch students: ${studentsError.message}`);
  }

  if (!students || students.length === 0) {
    logger.info('updateStudentActivityStatus: done', {
      processed: 0,
      activated: 0,
      deactivated: 0,
    });
    return result;
  }

  for (const student of students) {
    result.processed++;

    const oneLesson = () =>
      supabase
        .from('lessons')
        .select('scheduled_at')
        .eq('student_id', student.id)
        .is('deleted_at', null)
        .limit(1);

    // Get last completed lesson
    const { data: lastCompleted, error: lastCompletedError } = await oneLesson()
      .eq('status', 'COMPLETED')
      .order('scheduled_at', { ascending: false })
      .maybeSingle();

    // Get next scheduled lesson
    const { data: nextScheduled, error: nextScheduledError } = await oneLesson()
      .eq('status', 'SCHEDULED')
      .gte('scheduled_at', now.toISOString())
      .order('scheduled_at', { ascending: true })
      .maybeSingle();

    // A failed read is not "no lessons": leave the status for the next run.
    const readError = lastCompletedError ?? nextScheduledError;
    if (readError) {
      logger.error(`Failed to read lessons of student ${student.id}:`, readError);
      continue;
    }

    const hasRecentLesson = !!lastCompleted && new Date(lastCompleted.scheduled_at) >= cutoffDate;
    const hasFutureLesson = !!nextScheduled;

    // Determine new status
    let newStatus = student.student_status;

    if (student.student_status === 'active') {
      // Archive if no recent lessons AND no future lessons
      if (!hasRecentLesson && !hasFutureLesson) {
        newStatus = 'archived';
      }
    } else if (student.student_status === 'archived') {
      // Reactivate if has recent lesson OR has future lesson
      if (hasRecentLesson || hasFutureLesson) {
        newStatus = 'active';
      }
    }

    // Update if status changed
    if (newStatus !== student.student_status) {
      const activity = { hasRecentLesson, hasFutureLesson };
      if (!(await updateStudentStatus(supabase, student, newStatus, activity))) continue;

      const studentInfo = {
        id: student.id,
        email: student.email,
        full_name: student.full_name,
      };

      if (newStatus === 'active') {
        result.activatedCount++;
        result.activated.push(studentInfo);
      } else {
        result.deactivatedCount++;
        result.deactivated.push(studentInfo);
      }
    }
  }

  logger.info('updateStudentActivityStatus: done', {
    processed: result.processed,
    activated: result.activatedCount,
    deactivated: result.deactivatedCount,
  });

  return result;
}

/**
 * Updates student status and logs to user_history. Returns whether the status
 * changed: false when the write failed, or when somebody changed the status
 * after this run read it.
 */
async function updateStudentStatus(
  supabase: SupabaseClient,
  { id: studentId, student_status: previousStatus }: { id: string; student_status: StudentStatus },
  newStatus: StudentStatus,
  context: { hasRecentLesson: boolean; hasFutureLesson: boolean }
): Promise<boolean> {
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
    return false;
  }
  if (!changed?.length) return false;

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
  return true;
}
