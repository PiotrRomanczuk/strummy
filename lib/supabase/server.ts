import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabaseConfig } from './config';

/**
 * If using Fluid compute: Don't put this client in a global variable. Always create a new client within each
 * function when using it.
 *
 * `authorization`: the `Authorization` header of a request signed in with a session
 * token instead of the cookie. The database then sees that account (RLS applies as
 * usual); pass it only after `withApiAuth` has accepted the token.
 */
export async function createClient({ authorization }: { authorization?: string } = {}) {
  const cookieStore = await cookies();
  const forceRemote = cookieStore.get('sb-provider-preference')?.value === 'remote';
  const { url, anonKey } = getSupabaseConfig({ forceRemote });

  return createServerClient(url, anonKey, {
    ...(authorization && { global: { headers: { Authorization: authorization } } }),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // The `setAll` method was called from a Server Component.
          // This can be ignored if you have middleware refreshing
          // user sessions.
        }
      },
    },
  });
}
