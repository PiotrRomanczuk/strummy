/**
 * Which session of this browser was started by a password-reset link.
 *
 * The link signs a person in with tokens in the URL fragment, and works once.
 * Whoever opens the mail again is still signed in by the first click, so the
 * form can go on with that session. It must be exactly that session: on a
 * shared computer the person signed in may be somebody else. The access token
 * does not say "recovery" (only the older code links did, `recovery-session.ts`),
 * so the browser keeps the id of the session itself, which token refreshes keep.
 */
export const RECOVERY_SESSION_KEY = 'strummy.recovery-session';

/** The auth server's `session_id` claim. Not a check: the token comes from this browser's own client. */
function sessionIdOf(accessToken: string): string | null {
  try {
    const payload = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims: { session_id?: unknown } = JSON.parse(atob(payload));
    return typeof claims.session_id === 'string' ? claims.session_id : null;
  } catch {
    return null;
  }
}

/** Without storage (blocked by the browser) a second click only says that the link was used. */
export function rememberRecoveryLink(accessToken: string): void {
  const sessionId = sessionIdOf(accessToken);
  try {
    if (sessionId) localStorage.setItem(RECOVERY_SESSION_KEY, sessionId);
  } catch {
    // See above.
  }
}

export function isFromRecoveryLink(accessToken: string | undefined): boolean {
  const sessionId = accessToken ? sessionIdOf(accessToken) : null;
  try {
    return sessionId !== null && localStorage.getItem(RECOVERY_SESSION_KEY) === sessionId;
  } catch {
    return false;
  }
}

/** The new password is saved: the link has done its work. */
export function forgetRecoveryLink(): void {
  try {
    localStorage.removeItem(RECOVERY_SESSION_KEY);
  } catch {
    // Nothing was kept either.
  }
}
