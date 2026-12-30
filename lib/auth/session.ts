import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { toSessionUser, type SessionUser } from '@/lib/auth/session-user';

export type { SessionUser } from '@/lib/auth/session-user';

/**
 * The server-side answer to "who is signed in". Every Server Component, Server
 * Action and route asks here, so the auth server can be replaced in one place
 * (ADR-0004). The request proxy has its own entry in `session-proxy.ts`: it
 * reads cookies from the request, not from `next/headers`.
 */

/** The person behind the session cookie, or `null` when there is no valid session. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return toSessionUser(data.user);
}

/** The person a bearer session token belongs to, or `null` when it is not valid. */
export async function getBearerUser(token: string): Promise<SessionUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return toSessionUser(data.user);
}

/** Why a sign-out failed, for the log; never shown to the person. */
export interface SignOutError {
  message: string;
  status?: number;
  code?: string;
}

/** Ends the session of this browser only; other devices stay signed in. */
export async function signOutServer(): Promise<{ error: SignOutError | null }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (!error) return { error: null };
  return { error: { message: error.message, status: error.status, code: error.code } };
}
