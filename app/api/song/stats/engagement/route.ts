import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';
import { computeTeachingStats } from './helpers';

export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: ['admin', 'teacher'] }, async () => {
    try {
      // The caller's own session: RLS counts a teacher's own students only and
      // every student for the admin. The service role would count everyone.
      const supabase = await createClient();
      const result = await computeTeachingStats(supabase);
      return NextResponse.json(result);
    } catch (err) {
      logger.error('[SongStatsEngagement] Error:', err);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
