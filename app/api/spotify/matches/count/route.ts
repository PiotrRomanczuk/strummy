import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';
import { dbErrorResponse } from '@/lib/api/error-response';

/** Number of pending Spotify matches. Admin only. */
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, async () => {
    const supabase = await createClient();

    try {
      const { count, error } = await supabase
        .from('spotify_matches')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending');

      if (error) {
        return dbErrorResponse(error, 'Error counting pending Spotify matches');
      }

      return NextResponse.json({ count: count || 0 });
    } catch (error) {
      logger.error('Error fetching pending count:', error);
      return NextResponse.json({ error: 'Failed to fetch count' }, { status: 500 });
    }
  });
}
