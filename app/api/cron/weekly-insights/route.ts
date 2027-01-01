import { NextResponse } from 'next/server';
import { sendWeeklyInsightsOnce } from '@/lib/cron/owner-mails';
import { verifyCronSecret } from '@/lib/auth/cron-auth';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

/**
 * GET /api/cron/weekly-insights
 * Cron job that sends weekly insight emails to all teachers
 * Runs every Monday at 9 AM UTC
 */
export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  try {
    const outcome = await sendWeeklyInsightsOnce();
    if (outcome.skipped) {
      return NextResponse.json({ success: true, skipped: true, reason: outcome.reason });
    }
    const result = outcome.result;

    if (result.success) {
      return NextResponse.json({
        success: true,
        emailsSent: result.emailsSent,
      });
    } else {
      logger.error('[Cron] Failed to send weekly insights:', result.errors);
      return NextResponse.json(
        {
          success: false,
          emailsSent: result.emailsSent,
          errors: result.errors,
        },
        { status: 200 }
      );
    }
  } catch (error) {
    logger.error('[Cron] Unexpected error:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 200 });
  }
}
