import { getGoogleAuthUrl } from '@/lib/google';
import { createClient } from '@/lib/supabase/server';
import { canConnectGoogle } from '@/lib/auth/google-integration-access';
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  newOAuthState,
  oauthStateCookieOptions,
  oauthStateCookieValue,
} from '@/lib/auth/google-oauth-state';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextRequest } from 'next/server';

/**
 * Starts connecting the signed-in user's Google account. Anonymous visitors
 * go to sign-in; only teachers and admins may connect (`canConnectGoogle`).
 * The `state` sent to Google is also stored, bound to this account, in a
 * short-lived cookie that /api/oauth2/callback checks before it accepts the code.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return redirect('/sign-in');
  }
  if (!(await canConnectGoogle(user))) {
    return redirect('/dashboard?error=google_auth_forbidden');
  }

  const state = newOAuthState();
  const isHttps = request.nextUrl.protocol === 'https:';
  (await cookies()).set(
    GOOGLE_OAUTH_STATE_COOKIE,
    oauthStateCookieValue(user.id, state),
    oauthStateCookieOptions(isHttps)
  );

  const redirectUri = `${request.nextUrl.origin}/api/oauth2/callback`;
  return redirect(getGoogleAuthUrl({ state, redirectUri }));
}
