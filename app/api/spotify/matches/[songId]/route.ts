import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { parseId } from '@/lib/api/validate-id';
import { logger } from '@/lib/logger';

/** The most recent pending match of one song. Admin only. */
export async function GET(request: Request, { params }: { params: Promise<{ songId: string }> }) {
  return withApiAuth(request, { requiredRole: 'admin' }, async () => {
    const parsed = parseId((await params).songId, 'Song');
    if (!parsed.ok) return parsed.response;

    const supabase = await createClient();

    try {
      // Get the most recent pending match for this song
      const { data: match, error } = await supabase
        .from('spotify_matches')
        .select('*')
        .eq('song_id', parsed.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No rows returned
          return NextResponse.json({ match: null });
        }
        throw error;
      }

      return NextResponse.json({ match });
    } catch (error) {
      logger.error('Failed to fetch match:', error);
      return NextResponse.json({ error: 'Failed to fetch match data' }, { status: 500 });
    }
  });
}
