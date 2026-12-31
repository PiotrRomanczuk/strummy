/**
 * Vercel Cron Job: Update Student Activity Status
 *
 * Runs daily at 2 AM UTC to automatically update student_status based on lesson activity:
 * - Students become "inactive" if no completed lesson in last 28 days AND no future scheduled lessons
 * - Students return to "active" if they have a future scheduled lesson
 *
 * @route GET /api/cron/update-student-status
 */

import { NextResponse } from 'next/server';
import { updateStudentActivityStatus } from '@/lib/services/student-activity-service';
import { verifyCronSecret } from '@/lib/auth/cron-auth';
import { batchOutcome } from '@/lib/cron/job-outcome';
import { createLogger } from '@/lib/logger';

const log = createLogger('cron:update-student-status');

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  try {
    const result = await updateStudentActivityStatus();
    log.info('Student status update completed', {
      processed: result.processed,
      activatedCount: result.activatedCount,
      deactivatedCount: result.deactivatedCount,
    });

    const outcome = batchOutcome(result.failed, result.processed, 'status updates failed');
    return NextResponse.json(
      { ...outcome, ...result, timestamp: new Date().toISOString() },
      { status: outcome.success ? 200 : 500 }
    );
  } catch (error) {
    log.error('Student status update failed', error);
    // 500 so the scheduler and monitoring see the failure; the body keeps
    // `success: false` for callers that read the JSON.
    return NextResponse.json(
      { success: false, error: 'Internal server error', timestamp: new Date().toISOString() },
      { status: 500 }
    );
  }
}
