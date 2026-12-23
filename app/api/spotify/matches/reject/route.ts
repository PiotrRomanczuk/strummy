import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

const BodySchema = z.object({ matchId: z.guid() });

/** Reject a Spotify match. Admin only. */
export async function POST(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, async ({ profileId }) => {
    const supabase = await createClient();

    try {
      const parsed = BodySchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) {
        return NextResponse.json({ error: 'matchId is required' }, { status: 400 });
      }
      const { matchId } = parsed.data;

      // Update the match status to rejected
      const { error } = await supabase
        .from('spotify_matches')
        .update({
          status: 'rejected',
          reviewed_at: new Date().toISOString(),
          reviewed_by: profileId, // FK → profiles, not the auth id (#1079)
        })
        .eq('id', matchId);

      if (error) {
        throw error;
      }

      return NextResponse.json({
        success: true,
        message: 'Match rejected',
      });
    } catch (error) {
      logger.error('Failed to reject match:', error);
      return NextResponse.json({ error: 'Failed to reject match' }, { status: 500 });
    }
  });
}
