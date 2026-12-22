import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { strayAuthCodeRedirect } from '@/lib/auth/stray-auth-code';
import { middlewareLogger as log } from '@/lib/logger/edge-logger';
import {
  LOCALE_COOKIE,
  isAppLocale,
  resolveLocaleFromAcceptLanguage,
  type AppLocale,
} from '@/i18n/locales';
import { cspScriptSrc } from '@/lib/config/csp-script-src';
import { isRouteEnabled } from '@/lib/config/modules';

/**
 * `?lang=pl` on any matched route. Campaign links are pasted into places that
 * strip or ignore browser language — a Facebook in-app browser, a teacher on a
 * borrowed laptop set to English — so the language has to be forceable from
 * the URL itself, not only sniffed from the request.
 */
function resolveExplicitLocale(request: NextRequest): AppLocale | null {
  const requested = request.nextUrl.searchParams.get('lang');
  return isAppLocale(requested) ? requested : null;
}

// The configured Supabase stacks are not always *.supabase.co — self-hosted
// dev/prod stacks live on LAN IPs or tunnel domains. The browser talks to
// them directly (supabase-js, storage images, realtime websockets), so their
// origins must be in connect-src/img-src or those calls are silently blocked
// (the "Local DB — Connection Failed" badge on phones was exactly this).
const supabaseOrigins = [
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL,
  process.env.NEXT_PUBLIC_SUPABASE_URL,
]
  .filter((u): u is string => !!u)
  .flatMap((u) => {
    try {
      const parsed = new URL(u);
      const ws = `${parsed.protocol === 'https:' ? 'wss' : 'ws'}://${parsed.host}`;
      return [parsed.origin, ws];
    } catch {
      return [];
    }
  })
  .join(' ');

// Content Security Policy directives
// 'unsafe-inline' for style-src is required by Tailwind CSS v4
// 'unsafe-eval' only outside production (cspScriptSrc)
const CSP_HEADER = [
  "default-src 'self'",
  // Scripts: see lib/config/csp-script-src.ts (eval only in dev, #3747).
  cspScriptSrc(process.env.NODE_ENV),
  // Styles: self + Tailwind requires unsafe-inline for runtime styles;
  // Google Fonts stylesheet for Material Symbols Outlined (loaded in app/layout.tsx)
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  // Images: self, data URIs, Supabase storage (cloud + configured stacks), Spotify CDN
  // Avatars: Google sign-in (lh3.googleusercontent.com) and the demo cohort (i.pravatar.cc).
  `img-src 'self' data: https://*.supabase.co https://i.scdn.co https://lh3.googleusercontent.com https://i.pravatar.cc ${supabaseOrigins}`.trim(),
  // Audio: song recordings (songs.audio_files) are uploaded to Supabase Storage.
  // Without this, default-src 'self' blocks every <audio> on the song page.
  // data: covers inline clips (the audio-player E2E uses a data: WAV); media
  // cannot execute code, so this widens nothing that matters.
  `media-src 'self' blob: data: https://*.supabase.co ${supabaseOrigins}`.trim(),
  // Fonts: self + Google Fonts file host (gstatic) for Material Symbols glyphs
  "font-src 'self' https://fonts.gstatic.com",
  // API connections: self, Supabase REST + realtime (cloud + configured stacks), Google OAuth, Sentry
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://accounts.google.com https://sentry.io https://*.sentry.io https://us.i.posthog.com https://us-assets.i.posthog.com ${supabaseOrigins}`.trim(),
  // Frames: only the privacy-enhanced YouTube player of the song card (SNG-17). Who may frame Strummy itself
  // is X-Frame-Options / frame-ancestors, unaffected.
  'frame-src https://www.youtube-nocookie.com',
  // Workers: self only (Next.js service worker)
  "worker-src 'self' blob:",
  // Form submissions: self only
  "form-action 'self'",
].join('; ');

// upgrade-insecure-requests only makes sense when the site is actually served
// over HTTPS (it prevents mixed content there). On a plain-HTTP host it
// force-upgrades every asset URL to https:// and the page loads with zero
// CSS/JS — browsers exempt localhost but NOT LAN IPs, which is exactly how
// phone testing against http://192.168.1.75:<port> breaks while every
// localhost test stays green.
const CSP_HEADER_HTTPS = `${CSP_HEADER}; upgrade-insecure-requests`;

function setSecurityHeaders(request: NextRequest, response: NextResponse) {
  const isHttps =
    request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  response.headers.set('Content-Security-Policy', isHttps ? CSP_HEADER_HTTPS : CSP_HEADER);
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

/** 404 for a switched-off module (lib/config/modules.ts), null when the path is on. */
function blockDisabledModule(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  if (isRouteEnabled(pathname)) return null;
  log.info(`Module switched off: ${pathname}`);
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  // No such route exists, so Next renders app/not-found.tsx with status 404.
  const response = NextResponse.rewrite(new URL('/module-disabled', request.url));
  setSecurityHeaders(request, response);
  return response;
}

export async function proxy(request: NextRequest) {
  const blocked = blockDisabledModule(request);
  if (blocked) return blocked;
  // API routes are matched for the module check only: they authenticate
  // themselves, so they skip the session, locale and header work below.
  if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.next();

  log.info(`${request.method} ${request.nextUrl.pathname}`);
  log.debug('Request cookies', {
    cookies: request.cookies
      .getAll()
      .map((c) => c.name)
      .join(', '),
  });

  const callbackPath = strayAuthCodeRedirect(request.nextUrl.pathname, request.nextUrl.search);
  if (callbackPath) {
    log.info('Forwarding stray auth code to /auth/callback');
    return NextResponse.redirect(new URL(callbackPath, request.url));
  }

  let supabaseUrl: string | undefined;
  let supabaseAnonKey: string | undefined;
  try {
    const config = getSupabaseConfig();
    supabaseUrl = config.url;
    supabaseAnonKey = config.anonKey;
  } catch {
    // Config missing — handled below
  }

  // Skip middleware if Supabase is not configured. In production nothing could
  // verify a session then, so the dashboard refuses instead of failing open.
  if (!supabaseUrl || !supabaseAnonKey) {
    const isProduction = process.env.NODE_ENV === 'production';
    if (isProduction && request.nextUrl.pathname.startsWith('/dashboard')) {
      log.error('Supabase config missing in production, refusing dashboard request');
      return new NextResponse('Service unavailable', { status: 503 });
    }
    return NextResponse.next();
  }

  // Create a response that we can mutate
  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // Create a Supabase client using @supabase/ssr for proper cookie handling
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        log.debug('cookies.getAll called');
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        log.debug('cookies.setAll called', {
          cookies: cookiesToSet.map((c) => c.name),
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Get the current user - this will not throw errors for missing tokens
  // Use getUser instead of getSession for better security and reliability in middleware
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  // debug, not info, and no email: since STR-3 this runs on every page
  // request, and an info line per navigation carrying the address is log
  // noise plus personal data in the logs.
  log.debug('Auth Check', {
    hasUser: !!user,
    userId: user?.id,
    error: userError?.message,
  });

  const pathname = request.nextUrl.pathname;
  const isDashboard = pathname.startsWith('/dashboard');

  // Resolve the effective locale for this request: authed DB preference (set
  // below, for dashboard routes) > existing NEXT_LOCALE cookie > Accept-Language
  // > default. Written back as a cookie every time it changes so i18n/request.ts
  // (which only reads the cookie) stays in sync without its own DB round-trip.
  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const explicitLocale = resolveExplicitLocale(request);
  let resolvedLocale: AppLocale =
    explicitLocale ??
    (isAppLocale(cookieLocale)
      ? cookieLocale
      : resolveLocaleFromAcceptLanguage(request.headers.get('accept-language')));

  // Enforce auth for dashboard routes
  if (isDashboard && !user) {
    log.info('Redirecting to sign-in (unauthenticated)');
    const url = request.nextUrl.clone();
    url.pathname = '/sign-in';
    // Preserve original destination (query included) for post-login redirect;
    // the sign-in page validates it with postLoginPath.
    url.search = '';
    url.searchParams.set('redirect', `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  // Check if user account is deactivated and fetch role flags (for dashboard routes only)
  if (isDashboard && user) {
    // `user.id` is an auth id; profiles.id is an independent PK since the July
    // 2026 rebuild, so this MUST match on user_id. Matching on id resolved
    // `profile` to null for every post-rebuild account, which silently skipped
    // the deactivation check below — a fail-open, not a lockout.
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('is_active, is_admin, is_teacher, is_student, locale')
      .eq('user_id', user.id)
      .single();

    // Distinguish "the query broke" from "this user genuinely has no profile".
    //
    // A broken query (missing column, permission, network) means we cannot tell
    // whether the account is deactivated — fail CLOSED, because that ambiguity
    // is exactly how the deactivation check silently stopped running before.
    //
    // PGRST116 (no rows) is different: deactivation sets is_active=false on an
    // EXISTING row, so a user with no row was never deactivated. That is a data
    // -integrity problem worth shouting about, not a reason to bounce them —
    // production currently has several such auth accounts, and locking them
    // into a redirect loop would protect nobody.
    const isNoProfileRow = profileError?.code === 'PGRST116';

    if (profileError && !isNoProfileRow) {
      log.warn('Profile lookup failed in proxy — failing closed', {
        userId: user.id,
        error: profileError.message,
      });
      const url = request.nextUrl.clone();
      url.pathname = '/sign-in';
      url.searchParams.set('error', 'profile_unavailable');
      return NextResponse.redirect(url);
    }

    if (!profile) {
      log.warn('Signed-in user has no profile row', { userId: user.id });
    }

    // A saved preference beats sniffing, but not an explicit `?lang=` — that
    // is a deliberate act by whoever opened the link, so it wins for this
    // request. It only rewrites the cookie, never the stored preference.
    if (!explicitLocale && isAppLocale(profile?.locale)) {
      resolvedLocale = profile.locale;
    }

    // Only an existing row can be deactivated; `profile?.` keeps the no-row
    // case falling through rather than throwing.
    if (profile?.is_active === false) {
      log.info('Redirecting to sign-in (account deactivated)', { userId: user.id });
      await supabase.auth.signOut();
      const url = request.nextUrl.clone();
      url.pathname = '/sign-in';
      url.searchParams.set('error', 'account_deactivated');
      return NextResponse.redirect(url);
    }

    // Admin gating: block /dashboard/admin without admin role from DB
    if (pathname.startsWith('/dashboard/admin') && !profile?.is_admin) {
      log.info('Redirecting to dashboard (forbidden admin access)');
      const url = request.nextUrl.clone();
      url.pathname = '/dashboard';
      url.searchParams.set('error', 'forbidden');
      return NextResponse.redirect(url);
    }

    // Build roles array from DB booleans for downstream usage
    const roles: string[] = [];
    if (profile?.is_admin) roles.push('admin');
    if (profile?.is_teacher) roles.push('teacher');
    if (profile?.is_student) roles.push('student');

    // Attach user id and roles to headers for downstream usage
    response.headers.set('x-user-id', user.id);
    if (roles.length) {
      response.headers.set('x-user-roles', roles.join(','));
    }
  } else if (user) {
    // Non-dashboard route but user is authenticated
    response.headers.set('x-user-id', user.id);
  }

  if (cookieLocale !== resolvedLocale) {
    response.cookies.set(LOCALE_COOKIE, resolvedLocale, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
    });
  }

  setSecurityHeaders(request, response);

  return response;
}

// Configure which routes use this middleware
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes — matched separately below, for the module check)
     * - ingest (PostHog reverse proxy — see next.config.ts rewrites)
     * - monitoring (Sentry tunnelRoute — see next.config.ts). Excluded per
     *   Sentry's documented guidance, and because otherwise every browser
     *   error POST pays a pointless `supabase.auth.getUser()` round-trip
     *   before reaching the tunnel. Note the auth *redirect* below is scoped
     *   to /dashboard, so reports were never actually being dropped — this
     *   is latency and defence-in-depth, not a bug fix.
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     *
     * Auth pages stay in the match: the proxy is the only thing that sets CSP
     * and X-Frame-Options, and a sign-in form is the last page to leave
     * frameable.
     */
    '/((?!api|ingest|monitoring|_next/static|_next/image|favicon.ico|.*\\..*).*)',
    /*
     * `.*\\..*` = "any path containing a dot" (static files). It was written
     * `.*..*` until 2026-10-21 (STR-3): the unescaped middle dot matched any
     * character, so the proxy — CSP, X-Frame-Options, the locale cookie, the
     * edge /dashboard redirect — ran only on `/` and `/fretboard`. Guarded by
     * __tests__/architecture/proxy-matcher.test.ts.
     *
     * `/fretboard` stays listed explicitly: it is public, indexed and handed
     * out in campaign links, so it must never silently fall out of the match.
     */
    '/fretboard',
    /*
     * API routes, for the module check only (lib/config/modules.ts). Machine
     * endpoints are always on, so they never pay for the extra hop.
     */
    '/api/((?!auth/|cron/|health|oauth2/|webhooks/).*)',
  ],
};
