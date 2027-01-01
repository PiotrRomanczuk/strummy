import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import {
  SPOTIFY_STATE_COOKIE,
  SPOTIFY_STATE_COOKIE_MAX_AGE_SECONDS,
  SPOTIFY_STATE_COOKIE_PATH,
} from '@/lib/spotify-token-handoff';

const SCOPES = [
  'user-read-currently-playing',
  'playlist-modify-public',
  'playlist-modify-private',
].join(' ');

/**
 * GET /api/spotify/authorize
 * Redirects to Spotify OAuth login page. Admin-only.
 */
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, async () => {
    const clientId = process.env.SPOTIFY_CLIENT_ID;
    const redirectUri = process.env.SPOTIFY_REDIRECT_URI;

    if (!clientId || !redirectUri) {
      return NextResponse.json(
        { error: 'SPOTIFY_CLIENT_ID and SPOTIFY_REDIRECT_URI must be set' },
        { status: 500 }
      );
    }

    const state = randomBytes(32).toString('base64url');
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: SCOPES,
      redirect_uri: redirectUri,
      show_dialog: 'true',
      state,
    });

    const response = NextResponse.redirect(
      `https://accounts.spotify.com/authorize?${params.toString()}`
    );
    response.cookies.set(SPOTIFY_STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: SPOTIFY_STATE_COOKIE_PATH,
      maxAge: SPOTIFY_STATE_COOKIE_MAX_AGE_SECONDS,
    });
    return response;
  });
}
