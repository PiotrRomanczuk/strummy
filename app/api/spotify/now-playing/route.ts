import { NextResponse } from 'next/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { getCurrentlyPlaying } from '@/lib/spotify-user';
import { logger } from '@/lib/logger';

/**
 * GET /api/spotify/now-playing
 * Returns the currently playing Spotify track.
 * Admin only (session).
 */
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, async () => {
    try {
      const track = await getCurrentlyPlaying();

      if (!track) {
        return NextResponse.json({ playing: false }, { status: 200 });
      }

      return NextResponse.json({ playing: true, track }, { status: 200 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      if (message.includes('SPOTIFY_USER_REFRESH_TOKEN')) {
        return NextResponse.json(
          { error: 'Spotify not connected. Visit /dashboard/admin/spotify-connect' },
          { status: 503 }
        );
      }

      logger.error('[now-playing] Spotify request failed:', error);
      return NextResponse.json({ error: 'Spotify request failed' }, { status: 502 });
    }
  });
}
