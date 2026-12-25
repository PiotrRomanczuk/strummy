/**
 * Maps the English messages the auth layer produces — Zod issues from
 * `schemas/AuthSchema.ts`, the errors `app/auth/actions.ts` returns and the
 * auth server's refusals of a new password — to `Auth.*` message keys, so the
 * forms can show them in the viewer's language without changing the action
 * contract every caller and test depends on.
 *
 * Anything unrecognised (a raw GoTrue message, say) passes through as-is:
 * an English sentence is better than a blank alert.
 */
import { authLogger } from '@/lib/logger';

type Translate = (key: string, values?: Record<string, number>) => string;

const EXACT: Record<string, string> = {
  'Valid email required': 'emailInvalid',
  'Invalid email': 'emailInvalid',
  'Password is required': 'passwordRequired',
  'Password must be at least 8 characters': 'passwordMin8',
  'Password must contain at least one letter': 'passwordLetter',
  'Password must contain at least one number': 'passwordNumber',
  "Passwords don't match": 'passwordsDontMatch',
  'Please confirm your password': 'confirmPasswordRequired',
  'Invalid email or password. If you haven\'t set a password yet, please use "Forgot password?" to create one.':
    'errorInvalidCredentials',
  'Please confirm your email before signing in — check your inbox (and spam) for the confirmation link.':
    'errorEmailNotConfirmed',
  'Something went wrong. Try again in a moment.': 'errorTryAgain',
  'An unexpected error occurred': 'errorUnexpected',
  // Said by the auth server when it refuses a new password the form let through
  // (checked against the real one in auth-messages.rls.test.ts).
  'New password should be different from the old password.': 'passwordSameAsOld',
  'Password cannot be longer than 72 characters': 'passwordTooLong',
};

const WITH_MINUTES: [RegExp, string][] = [
  // Operation names have spaces and hyphens: "password reset", "sign-up" (#3733).
  [/^Too many [\w -]+ attempts\. Please try again in (\d+) minutes?\.$/, 'errorRateLimited'],
  [/^Account temporarily locked .* Try again in (\d+) minutes?\.$/, 'errorLocked'],
];

/** The translation of a known message, or null when the message is not one of ours. */
function matchAuthMessage(t: Translate, message: string): string | null {
  const key = EXACT[message];
  if (key) return t(key);
  for (const [pattern, minutesKey] of WITH_MINUTES) {
    const match = pattern.exec(message);
    if (match) return t(minutesKey, { minutes: Number(match[1]) });
  }
  return null;
}

export function translateAuthMessage(t: Translate, message: string): string {
  return matchAuthMessage(t, message) ?? message;
}

/**
 * For errors a user reads (not field validation): an unrecognised message —
 * a raw GoTrue sentence, usually English — is replaced by the generic Polish
 * line and the original goes to `onUnknown` (the logs), never to the screen.
 */
export function translateAuthError(
  t: Translate,
  message: string,
  onUnknown?: (original: string) => void,
  fallbackKey = 'errorUnexpected'
): string {
  const known = matchAuthMessage(t, message);
  if (known) return known;
  onUnknown?.(message);
  return t(fallbackKey);
}

/**
 * What a server action answered, or an error these forms can show when no
 * answer came: the phone went offline, the request timed out, a deploy happened
 * in between. The action's promise rejects then, and a form that only awaits it
 * stays locked on "Signing in…" with no message until the page is reloaded.
 */
export async function answerOrError<T>(request: Promise<T>): Promise<T | { error: string }> {
  try {
    return await request;
  } catch (reason) {
    authLogger.warn('No answer from the server', { reason: String(reason) });
    return { error: 'An unexpected error occurred' };
  }
}
