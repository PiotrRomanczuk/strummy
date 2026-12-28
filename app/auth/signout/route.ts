import { NextResponse } from 'next/server';

import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/signout');

/**
 * Sign out via a plain navigation.
 *
 * The session is an `sb-<ref>-auth-token` **cookie** written by the SSR client —
 * `supabase.auth.signOut()` in the browser clears localStorage and leaves the
 * cookie untouched, so middleware kept seeing a valid session and bounced the
 * user straight back to the dashboard. On a shared machine that means "Sign out"
 * did not sign anyone out.
 *
 * This is a route handler rather than a client call on purpose: a navigation
 * cannot silently no-op the way a floating promise can (the previous client
 * implementation failed with no redirect, no error and no log), the response
 * carries the cleared cookie, and it still works with JS disabled or broken.
 *
 * It ends this browser's session only (`scope: 'local'`): the cookie goes even
 * when the auth server does not answer, and the same account goes on elsewhere,
 * be it the person's phone or another visitor of the demo, which is one account
 * shared by all of them. A new password ends every other session.
 */
export async function GET(request: Request) {
  const redirectTo = new URL('/sign-in', request.url);

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error)
      log.warn('signOut failed; redirecting anyway', { status: error.status, code: error.code });
  } catch (error) {
    log.error('signOut threw; redirecting anyway', error);
  }

  // 303 so the browser issues a GET for /sign-in regardless of how it got here.
  return NextResponse.redirect(redirectTo, { status: 303 });
}
