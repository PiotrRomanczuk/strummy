import { authLogger } from '@/lib/logger';

/** The sentence the auth actions use for a failure they cannot name; the forms translate it. */
const NO_ANSWER = { error: 'An unexpected error occurred' };

/**
 * What a server action answered, or an error when no answer came: the phone
 * went offline, the request timed out, a deploy happened in between. The
 * action's promise rejects then, and a form that only awaits it stays locked
 * on "Signing in…" with no message until the page is reloaded.
 */
export async function answerOrError<T>(request: Promise<T>): Promise<T | { error: string }> {
  try {
    return await request;
  } catch (reason) {
    authLogger.warn('No answer from the server', { reason: String(reason) });
    return NO_ANSWER;
  }
}
