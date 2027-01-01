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

/**
 * Why the auth server refused. Meant for the log. Some callers
 * still show `message` to a person (unlinking a sign-in method); do not add new ones.
 */
export interface SessionError {
  message: string;
  status?: number;
  code?: string;
}

/** Ends the session of this browser only; other devices stay signed in. */
export async function signOutServer(): Promise<{ error: SessionError | null }> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (!error) return { error: null };
  return { error: { message: error.message, status: error.status, code: error.code } };
}

/**
 * Removes one sign-in method of the signed-in person. `identityId` is the id in
 * `SessionUser.identities`; `not-found` when the auth server does not list it.
 */
export async function unlinkSessionIdentity(
  identityId: string
): Promise<{ error: SessionError | 'not-found' | null }> {
  const supabase = await createClient();
  const { data, error: readError } = await supabase.auth.getUser();
  const identity = data.user?.identities?.find((candidate) => candidate.id === identityId);
  if (readError || !identity) return { error: 'not-found' };
  const { error } = await supabase.auth.unlinkIdentity(identity);
  return { error };
}
