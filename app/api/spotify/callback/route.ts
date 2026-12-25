import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { logger } from '@/lib/logger';
import { fetchWithTimeout } from '@/lib/fetch-with-timeout';
import {
  SPOTIFY_STATE_COOKIE,
  SPOTIFY_STATE_COOKIE_PATH,
  SPOTIFY_TOKEN_COOKIE,
  SPOTIFY_TOKEN_COOKIE_MAX_AGE_SECONDS,
  SPOTIFY_TOKEN_COOKIE_PATH,
} from '@/lib/spotify-token-handoff';

const TOKEN_EXCHANGE_TIMEOUT_MS = 10_000;

function back(request: Request, query: string): NextResponse {
  const response = NextResponse.redirect(
    new URL(`/dashboard/admin/spotify-connect?${query}`, request.url)
  );
  // The state is single-use whatever the outcome.
  response.cookies.set(SPOTIFY_STATE_COOKIE, '', { path: SPOTIFY_STATE_COOKIE_PATH, maxAge: 0 });
  return response;
}

function stateCookie(request: Request): string | null {
  const header = request.headers.get('cookie') ?? '';
  const pair = header.split(/;\s*/).find((part) => part.startsWith(`${SPOTIFY_STATE_COOKIE}=`));
  return pair ? pair.slice(SPOTIFY_STATE_COOKIE.length + 1) : null;
}

/** True only when this browser started the flow: the cookie equals the returned `state`. */
function stateMatches(request: Request, returned: string | null): boolean {
  const expected = stateCookie(request);
  if (!expected || !returned) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(returned);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * GET /api/spotify/callback?code=...&state=...
 * Exchanges the OAuth authorization code for access + refresh tokens, only for
 * the admin whose browser started the flow (`state` cookie from `authorize`).
 * The refresh token is handed to the admin page through a one-time httpOnly
 * cookie (see `lib/spotify-token-handoff.ts`) for manual storage in env vars —
 * never in the redirect URL and never in the logs.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  if (!stateMatches(request, searchParams.get('state'))) {
    return back(request, 'error=invalid_state');
  }
  const { isAdmin } = await getUserWithRolesSSR();
  if (!isAdmin) return back(request, 'error=forbidden');

  if (error) {
    logger.error('[spotify-callback] OAuth error', { error });
    return back(request, `error=${encodeURIComponent(error)}`);
  }

  if (!code) return back(request, 'error=missing_code');

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    return NextResponse.json({ error: 'Spotify credentials not configured' }, { status: 500 });
  }

  // Exchange code for tokens
  // Authorization codes are single-use: time limit only, never retry.
  const tokenResponse = await fetchWithTimeout('https://accounts.spotify.com/api/token', {
    method: 'POST',
    timeoutMs: TOKEN_EXCHANGE_TIMEOUT_MS,
    retries: 0,
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }),
  });

  if (!tokenResponse.ok) {
    logger.error('[spotify-callback] Token exchange failed', {
      status: String(tokenResponse.status),
    });
    return back(request, 'error=token_exchange_failed');
  }

  const tokenData = await tokenResponse.json();
  const refreshToken: unknown = tokenData.refresh_token;

  if (typeof refreshToken !== 'string' || !refreshToken) {
    logger.error('[spotify-callback] Token response had no refresh_token');
    return back(request, 'error=no_refresh_token');
  }

  logger.info('[spotify-callback] OAuth successful, refresh token handed to the admin page');

  const response = back(request, 'success=true');
  response.cookies.set(SPOTIFY_TOKEN_COOKIE, refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: SPOTIFY_TOKEN_COOKIE_PATH,
    maxAge: SPOTIFY_TOKEN_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
}
