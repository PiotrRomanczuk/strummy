/**
 * Cron endpoint for renewing expiring Google Calendar webhooks
 *
 * This endpoint should be called daily by Vercel Cron or another scheduler
 * to ensure webhook subscriptions don't expire.
 *
 * Security: Protected by CRON_SECRET environment variable
 */

import { NextRequest, NextResponse } from 'next/server';
import { renewAndCleanWebhooks } from '@/lib/cron/composite-jobs';
import { verifyCronSecret } from '@/lib/auth/cron-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  const { success, renewal, cleanup, ...outcome } = await renewAndCleanWebhooks();

  return NextResponse.json(
    {
      success,
      ...outcome,
      timestamp: new Date().toISOString(),
      renewal: renewal && {
        totalChecked: renewal.totalChecked,
        renewed: renewal.renewed,
        failed: renewal.failed,
      },
      cleanup: { deleted: cleanup ?? 0 },
    },
    { status: 200 }
  );
}
