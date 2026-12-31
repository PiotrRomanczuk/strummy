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
import { updateStudentStatus } from './student-activity-status-write';

type SupabaseClient = ReturnType<typeof createAdminClient>;

const INACTIVITY_DAYS = 28;

interface StatusUpdateResult {
  processed: number;
  activatedCount: number;
  deactivatedCount: number;
  /** Students whose lessons could not be read or whose change could not be written. */
  failed: number;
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
    failed: 0,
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
    throw new Error('Failed to fetch students');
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
      result.failed++;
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
      const write = await updateStudentStatus(supabase, student, newStatus, activity);
      if (write.failed) result.failed++;
      if (!write.changed) continue;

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
    failed: result.failed,
  });

  return result;
}
