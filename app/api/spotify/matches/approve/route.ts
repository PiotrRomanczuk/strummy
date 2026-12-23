import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createTypedClient } from '@/lib/supabase/typed-server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';
import { songFieldsFromMatch } from '@/app/api/spotify/spotify-match.helpers';

const BodySchema = z.object({ matchId: z.guid(), songId: z.guid() });

/** Approve a Spotify match and copy its data to the song. Admin only. */
export async function POST(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, async ({ profileId }) => {
    const supabase = await createTypedClient();

    try {
      const parsed = BodySchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) {
        return NextResponse.json({ error: 'matchId and songId are required' }, { status: 400 });
      }
      const { matchId, songId } = parsed.data;

      // Get the match details
      const { data: match, error: matchError } = await supabase
        .from('spotify_matches')
        .select('*')
        .eq('id', matchId)
        .eq('song_id', songId)
        .single();

      if (matchError || !match) {
        return NextResponse.json({ error: 'Match not found' }, { status: 404 });
      }

      // Update the song with the match's Spotify data; fields the match lacks stay as they are
      const { error: updateError } = await supabase
        .from('songs')
        .update({ ...songFieldsFromMatch(match), updated_at: new Date().toISOString() })
        .eq('id', songId);

      if (updateError) {
        throw updateError;
      }

      // Reject any previous approved match for the same song+track to avoid
      // unique constraint violation on (song_id, track_id, status)
      await supabase
        .from('spotify_matches')
        .update({ status: 'rejected', review_notes: 'Replaced by newer match approval' })
        .eq('song_id', songId)
        .eq('track_id', match.track_id)
        .eq('status', 'approved')
        .neq('id', matchId);

      // Update the match status to approved
      const { error: statusError } = await supabase
        .from('spotify_matches')
        .update({
          status: 'approved',
          reviewed_at: new Date().toISOString(),
          reviewed_by: profileId, // FK → profiles, not the auth id (#1079)
        })
        .eq('id', matchId);

      if (statusError) {
        throw statusError;
      }

      return NextResponse.json({
        success: true,
        message: 'Match approved and song updated',
      });
    } catch (error) {
      logger.error('Failed to approve match:', error);
      return NextResponse.json({ error: 'Failed to approve match' }, { status: 500 });
    }
  });
}
