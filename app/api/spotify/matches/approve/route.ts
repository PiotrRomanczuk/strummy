import { NextResponse } from 'next/server';
import { createTypedClient } from '@/lib/supabase/typed-server';
import { TEST_ACCOUNT_MUTATION_ERROR, isDemoMutationBlocked } from '@/lib/auth/test-account-guard';
import { logger } from '@/lib/logger';
import { songFieldsFromMatch } from '@/app/api/spotify/spotify-match.helpers';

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
    const { matchId, songId } = body;

    if (!matchId || !songId) {
      return NextResponse.json({ error: 'matchId and songId are required' }, { status: 400 });
    }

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
        reviewed_by: profile.id, // FK → profiles, not the auth id (#1079)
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
    return NextResponse.json(
      {
        error: 'Failed to approve match',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
