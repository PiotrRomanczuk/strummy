import { NextResponse } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { isRecoverySession, RESET_PASSWORD_PATH } from '@/lib/auth/recovery-session';
import { updateLastSignIn } from '@/app/actions/account';
import { logEmailConfirmed } from '@/lib/auth/auth-event-logger';
import { postLoginPath } from '@/lib/auth/post-login-redirect';
import {
  hasProviderIdentity,
  isPasswordPending,
  PASSWORD_PENDING_CLEARED,
} from '@/lib/auth/password-pending';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/callback');

/** Non-dashboard targets an auth email may send through this callback. */
const CALLBACK_EXTRA_PATHS = ['/reset-password'] as const;

/**
 * The origin the visitor used. Behind the load balancer that is
 * x-forwarded-host on the scheme they came in on (a production build served
 * without TLS — the E2E runner's `next start` — also sets x-forwarded-host, and
 * a hardcoded https sent that browser to a port that speaks plain http).
 * `allowSiteUrl`: when the request origin is localhost behind a proxy, fall
 * back to the configured site URL (the post-login target does; onboarding
 * never did).
 */
function publicBase(request: Request, origin: string, allowSiteUrl: boolean): string {
  if (process.env.NODE_ENV === 'development') return origin;
  const forwardedHost = request.headers.get('x-forwarded-host');
  if (forwardedHost) {
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim();
    return `${forwardedProto === 'http' ? 'http' : 'https'}://${forwardedHost}`;
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (allowSiteUrl && siteUrl && origin.includes('localhost')) return siteUrl.replace(/\/$/, '');
  return origin;
}

/**
 * Whether the signed-in user still has to pick a role. A profile that cannot
 * be read is not "no role": the user goes on to the requested page, where the
 * proxy reads the profile again and refuses on error.
 */
async function needsOnboarding(supabase: SupabaseClient, user: User): Promise<boolean> {
  // `profiles.id` is an independent PK from `auth.uid()` since the July 27
  // rebuild — `user.id` is the auth session id, so match on `user_id`.
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('is_student, is_teacher, is_admin')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    log.error('Could not read the profile after sign-in', error, { userId: user.id });
    return false;
  }
  return !profile?.is_student && !profile?.is_teacher && !profile?.is_admin;
}

/**
 * An invited student who signs in with Google has a credential and will never
 * set a password, so the invite's `password_pending` comes off here. Left on,
 * the dashboard sends them to /accept-invitation on every visit and the
 * teacher keeps seeing "Wyślij zaproszenie". A failure only logs: the
 * invitation form still clears it.
 */
async function clearPendingForProviderSignIn(supabase: SupabaseClient, user: User) {
  if (!isPasswordPending(user) || !hasProviderIdentity(user)) return;
  const { error } = await supabase.auth.updateUser({ data: PASSWORD_PENDING_CLEARED });
  if (error)
    log.warn('Could not clear password_pending after a provider sign-in', { userId: user.id });
}

/**
 * Where a link that gives no session leads. A reset link works once, but
 * whoever opened it and left the form is still signed in by it, so opening the
 * mail again brings them back to the form. Only a session made by a reset link
 * counts: on a shared computer the person signed in may be somebody else.
 */
async function deadLinkTarget(supabase: SupabaseClient, origin: string): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (!isRecoverySession(data?.session?.access_token)) return `${origin}/auth/auth-code-error`;
  // A fragment of our own: without one the browser carries over the auth
  // server's `#error=…`, which the form reads as "this link has expired".
  return `${origin}${RESET_PASSWORD_PATH}#again`;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  // `next` is appended to an origin below, so it must be a validated
  // same-origin path: a raw value like `@host` or `//host` would leave the site.
  const requestedNext = postLoginPath(searchParams.get('next'), CALLBACK_EXTRA_PATHS);

  const supabase = await createClient();
  if (!code) return NextResponse.redirect(await deadLinkTarget(supabase, origin));

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    log.warn('Code exchange failed', { status: error.status, code: error.code });
    return NextResponse.redirect(await deadLinkTarget(supabase, origin));
  }

  // A session from a reset link goes to the new-password form. GoTrue rejects
  // `?next=` on the redirect URL, so the session itself says so
  // (see lib/auth/recovery-session.ts).
  const isRecovery = isRecoverySession(data?.session?.access_token);
  const next = isRecovery ? RESET_PASSWORD_PATH : requestedNext;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await updateLastSignIn(user.id);
    await clearPendingForProviderSignIn(supabase, user);
    logEmailConfirmed(user.email ?? '', user.id);
    // A reset must reach the form even for an account without a role yet.
    if (!isRecovery && (await needsOnboarding(supabase, user))) {
      return NextResponse.redirect(`${publicBase(request, origin, false)}/onboarding`);
    }
  }

  return NextResponse.redirect(`${publicBase(request, origin, true)}${next}`);
}
