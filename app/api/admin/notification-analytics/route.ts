import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { readNotificationAnalytics } from '@/lib/services/notification-analytics';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin:notification-analytics');

/**
 * GET /api/admin/notification-analytics
 * Fetch notification analytics data for admin dashboard
 *
 * Query params:
 * - days: Number of days to look back (7, 30, or 90)
 */
export async function GET(request: NextRequest) {
  return withApiAuth(
    request,
    async () => {
      const { searchParams } = new URL(request.url);
      const days = parseInt(searchParams.get('days') || '30');

      if (![7, 30, 90].includes(days)) {
        return NextResponse.json({ error: 'Invalid days parameter' }, { status: 400 });
      }

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      try {
        // Admin client: platform-wide figures, behind the admin role below.
        const analytics = await readNotificationAnalytics(createAdminClient(), startDate);
        return NextResponse.json(analytics, { status: 200 });
      } catch (error) {
        log.error('Error in notification analytics API', error);
        return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
      }
    },
    { requiredRole: 'admin' }
  );
}
