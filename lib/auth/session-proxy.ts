import { createServerClient } from '@supabase/ssr';
import type { NextRequest, NextResponse } from 'next/server';
import { middlewareLogger as log } from '@/lib/logger/edge-logger';
import { toSessionUser, type SessionUser } from '@/lib/auth/session-user';

/**
 * The session seam for the request proxy. `proxy.ts` cannot use
 * `lib/auth/session.ts`: that one reads cookies through `next/headers`, while
 * the proxy reads them from the request and writes refreshed ones to both the
 * request and the response it passes on.
 */
export function openProxySession(
  request: NextRequest,
  response: NextResponse,
  config: { url: string; anonKey: string }
) {
  const db = createServerClient(config.url, config.anonKey, {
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

  return {
    /** A client acting as the signed-in person, for the proxy's own profile read. */
    db,
    /**
     * Verified against the auth server, not read from the cookie alone. A
     * missing or expired session is `user: null`, never a throw.
     */
    async getUser(): Promise<{ user: SessionUser | null; error?: string }> {
      const { data, error } = await db.auth.getUser();
      return { user: data.user ? toSessionUser(data.user) : null, error: error?.message };
    },
    /** Ends the session carried by this request. */
    async signOut(): Promise<void> {
      await db.auth.signOut();
    },
  };
}
