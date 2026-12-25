import { getGoogleOAuth2Client } from '@/lib/google';
import { createClient } from '@/lib/supabase/server';
import { canConnectGoogle } from '@/lib/auth/google-integration-access';
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  isOAuthStateValid,
  oauthStateCookieOptions,
  parseOAuthStateCookie,
} from '@/lib/auth/google-oauth-state';
import { cookies } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { NextRequest } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { logger } from '@/lib/logger';

/** Reads the `state` cookie set by /api/auth/google and expires it: one use. */
async function takeExpectedState(request: NextRequest): Promise<string | undefined> {
  const cookieStore = await cookies();
  const expected = cookieStore.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  const isHttps = request.nextUrl.protocol === 'https:';
  cookieStore.set(GOOGLE_OAUTH_STATE_COOKIE, '', oauthStateCookieOptions(isHttps, 0));
  return expected;
}

/** Why this signed-in account may not finish the flow (a redirect target), or null. */
async function refusalFor(user: User, owner: string): Promise<string | null> {
  // The flow belongs to the account that started it, and only staff connect.
  if (owner !== user.id) return '/dashboard?error=google_auth_state';
  if (!(await canConnectGoogle(user))) return '/dashboard?error=google_auth_forbidden';
  return null;
}

/** Exchanges the code and stores the tokens on `userId`; returns where to send the browser. */
async function storeGoogleTokens(
  request: NextRequest,
  code: string,
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<string> {
  const redirectUri = `${request.nextUrl.origin}/api/oauth2/callback`;
  const { tokens } = await getGoogleOAuth2Client(redirectUri).getToken(code);

  const { error: dbError } = await supabase.from('user_integrations').upsert({
    user_id: userId,
    provider: 'google',
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: tokens.expiry_date,
    updated_at: new Date().toISOString(),
  });
  if (dbError) {
    logger.error('Error storing tokens:', dbError);
    return '/dashboard?error=db_error';
  }
  return '/dashboard?success=google_connected';
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const expected = parseOAuthStateCookie(await takeExpectedState(request));

  if (error) {
    return redirect('/dashboard?error=google_auth_error');
  }

  if (!code) {
    return redirect('/dashboard?error=no_code');
  }

  // Only a code from a flow this browser started via /api/auth/google.
  if (!expected || !isOAuthStateValid(searchParams.get('state'), expected.state)) {
    return redirect('/dashboard?error=google_auth_state');
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return redirect('/login?error=unauthorized');
    }
    const refusal = await refusalFor(user, expected.owner);
    if (refusal) return redirect(refusal);

    return redirect(await storeGoogleTokens(request, code, supabase, user.id));
  } catch (error) {
    // redirect()/notFound() above throw a NEXT_REDIRECT control-flow error that
    // must propagate to Next.js, not be treated as a real failure here.
    unstable_rethrow(error);

    // Pass a plain message/stack, not the raw error instance: some upstream
    // error shapes (e.g. Google API GaxiosError, which wraps a native fetch
    // Response) crash Sentry's exception capture in production.
    logger.error(
      'Error exchanging code for tokens:',
      error instanceof Error
        ? { message: error.message, name: error.name, stack: error.stack }
        : error
    );
    return redirect('/dashboard?error=token_exchange_error');
  }
}
