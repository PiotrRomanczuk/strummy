import { createClient } from '@/lib/supabase/client';
import { PASSWORD_PENDING_CLEARED } from '@/lib/auth/password-pending';
import {
  forgetRecoveryLink,
  isFromRecoveryLink,
  rememberRecoveryLink,
} from '@/lib/auth/recovery-link';
import { toSessionUser, type SessionUser } from '@/lib/auth/session-user';

/**
 * The browser side of the session seam (ADR-0004): components and hooks ask
 * here who is signed in on this device, and change it here. Only `AuthProvider`,
 * which nothing mounts, still calls the client. The server side is `session.ts`. Failures come back as the
 * auth server's own text, for the caller to translate; a call that never
 * answers stays pending, and the screens put their own limit on it.
 */

type Outcome = { error: string | null };

/** A refusal without a text is still a refusal, never a success. */
const outcomeOf = (error: { message: string } | null): Outcome => ({
  error: error ? error.message || 'unknown' : null,
});

/**
 * Who is signed in here, checked with the auth server. Null also when the server
 * refuses or cannot be reached; rejects only on an unexpected error.
 */
export async function getBrowserUser(): Promise<SessionUser | null> {
  const { data } = await createClient().auth.getUser();
  return data.user ? toSessionUser(data.user) : null;
}

/** Signs this browser in with the tokens a mail link carried in its fragment. `type`: as in the link. */
export async function adoptLinkSession(tokens: {
  accessToken: string;
  refreshToken: string;
  type?: string;
}): Promise<Outcome> {
  const { error } = await createClient().auth.setSession({
    access_token: tokens.accessToken,
    refresh_token: tokens.refreshToken,
  });
  if (!error && tokens.type === 'recovery') rememberRecoveryLink(tokens.accessToken);
  return outcomeOf(error);
}

/** Whether the session here was started by a password-reset link that has not been used up yet. */
export async function hasRecoveryLinkSession(): Promise<boolean> {
  const { data } = await createClient().auth.getSession();
  return isFromRecoveryLink(data.session?.access_token);
}

/** Sets the password of whoever is signed in; an invited account stops being "password pending". */
export async function setPassword(password: string): Promise<Outcome> {
  const { error } = await createClient().auth.updateUser({
    password,
    data: PASSWORD_PENDING_CLEARED,
  });
  if (!error) forgetRecoveryLink();
  return outcomeOf(error);
}

/** Ends the session of this browser only; the account's other devices stay signed in. */
export async function signOutHere(): Promise<void> {
  await createClient().auth.signOut({ scope: 'local' });
}
