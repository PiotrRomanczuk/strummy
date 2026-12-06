import { NextResponse } from 'next/server';
import { createTypedClient } from '@/lib/supabase/typed-server';
import { getTrack } from '@/lib/spotify';
import type { SpotifyApiTrack } from '@/types/spotify';
import { z } from 'zod';
import { TEST_ACCOUNT_MUTATION_ERROR, isDemoMutationBlocked } from '@/lib/auth/test-account-guard';
import { logger } from '@/lib/logger';
import {
  songFieldsFromMatch,
  songSourceFromTrack,
  type MatchSongSource,
} from '@/app/api/spotify/spotify-match.helpers';

const ActionSchema = z.object({
  matchId: z.string().uuid(),
  action: z.enum(['approve', 'reject']),
  overrideSpotifyId: z.string().optional(),
});

export async function POST(request: Request) {
  const supabase = await createTypedClient();

  // Check authentication
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Check permissions
  const { data: profile } = await supabase
    // `profiles`, not the `user_overview` view: that view selects
    // `profiles.id AS user_id` and never exposes the auth linkage, so
    // filtering it by an auth id matched nothing and this guard 403'd
    // every caller, admins included.
    .from('profiles')
    .select('id, is_admin, is_teacher')
    .eq('user_id', user.id)
    .single();

  if (!profile || (!profile.is_admin && !profile.is_teacher)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Check if user is a test/development account
  const { data: devProfile } = await supabase
    .from('profiles')
    .select('is_development')
    .eq('user_id', user.id)
    .single();

  if (devProfile?.is_development) {
    return NextResponse.json({ error: TEST_ACCOUNT_MUTATION_ERROR }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }
    const { matchId, action, overrideSpotifyId } = parsed.data;

    // Get the match with song details
    const { data: match, error: fetchError } = await supabase
      .from('spotify_matches')
      .select(
        `
        *,
        songs!inner(id, title, author)
      `
      )
      .eq('id', matchId)
      .eq('status', 'pending')
      .single();

    if (fetchError || !match) {
      return NextResponse.json({ error: 'Match not found or already processed' }, { status: 404 });
    }

    if (action === 'approve') {
      // The original matched Spotify data, or the alternative track that was selected
      let spotifyData: MatchSongSource = match;

      if (overrideSpotifyId) {
        try {
          spotifyData = songSourceFromTrack((await getTrack(overrideSpotifyId)) as SpotifyApiTrack);
        } catch (error) {
          logger.error('Failed to fetch alternative Spotify track:', error);
          return NextResponse.json(
            { error: 'Failed to fetch alternative Spotify track data' },
            { status: 500 }
          );
        }
      }

      // Update the song with Spotify data; fields the match lacks stay as they are
      const { error: updateError } = await supabase
        .from('songs')
        .update({ ...songFieldsFromMatch(spotifyData), updated_at: new Date().toISOString() })
        .eq('id', match.song_id)
        .select()
        .single();

      if (updateError) {
        logger.error('❌ Update error:', updateError);
        return NextResponse.json(
          { error: `Failed to update song: ${updateError.message}` },
          { status: 500 }
        );
      }

      // Mark match as approved
      // First, delete any existing approved/rejected matches for this song to avoid unique constraint violations
      const { error: deleteError } = await supabase
        .from('spotify_matches')
        .delete()
        .eq('song_id', match.song_id)
        .neq('id', matchId);

      if (deleteError) {
        logger.warn('Could not delete old matches', { error: deleteError.message });
        // Continue anyway - this is not critical
      }

      const { error: approveError } = await supabase
        .from('spotify_matches')
        .update({
          status: 'approved',
          reviewed_by: profile.id, // FK → profiles, not the auth id (#1079)
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', matchId)
        .select()
        .single();

      if (approveError) {
        logger.error('❌ Approve error:', approveError);
        return NextResponse.json(
          { error: `Failed to mark as approved: ${approveError.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        action: 'approved',
        message: `Successfully updated "${match.songs.title}" with Spotify data`,
      });
    } else if (action === 'reject') {
      // Mark match as rejected
      const { error: rejectError } = await supabase
        .from('spotify_matches')
        .update({
          status: 'rejected',
          reviewed_by: profile.id, // FK → profiles, not the auth id (#1079)
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', matchId)
        .select()
        .single();

      if (rejectError) {
        logger.error('❌ Reject error:', rejectError);
        return NextResponse.json(
          { error: `Failed to mark as rejected: ${rejectError.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        action: 'rejected',
        message: `Rejected match for "${match.songs.title}"`,
      });
    }
  } catch (error) {
    logger.error('Error processing match action:', error);
    return NextResponse.json({ error: 'Failed to process match action' }, { status: 500 });
  }
}
