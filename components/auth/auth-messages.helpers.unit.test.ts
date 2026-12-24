import { answerOrError, translateAuthError, translateAuthMessage } from './auth-messages.helpers';

const t = (key: string, values?: Record<string, number>) =>
  values ? `${key}:${JSON.stringify(values)}` : key;

describe('translateAuthMessage', () => {
  it.each([
    ['Something went wrong. Try again in a moment.', 'errorTryAgain'],
    ['Valid email required', 'emailInvalid'],
    ['Password must be at least 8 characters', 'passwordMin8'],
    ["Passwords don't match", 'passwordsDontMatch'],
    [
      'Invalid email or password. If you haven\'t set a password yet, please use "Forgot password?" to create one.',
      'errorInvalidCredentials',
    ],
    [
      'Please confirm your email before signing in — check your inbox (and spam) for the confirmation link.',
      'errorEmailNotConfirmed',
    ],
    ['New password should be different from the old password.', 'passwordSameAsOld'],
    ['Password cannot be longer than 72 characters', 'passwordTooLong'],
  ])('maps "%s" to %s', (message, key) => {
    expect(translateAuthMessage(t, message)).toBe(key);
  });

  // These two strings are built in app/auth/actions.ts; if the wording there
  // changes, the user silently falls back to English — this test is the tripwire.
  it('carries the minutes through rate-limit and lockout messages', () => {
    expect(
      translateAuthMessage(t, 'Too many login attempts. Please try again in 15 minutes.')
    ).toBe('errorRateLimited:{"minutes":15}');
    // Multi-word and hyphenated operations fell back to "unexpected error" (#3733).
    expect(
      translateAuthMessage(t, 'Too many password reset attempts. Please try again in 60 minutes.')
    ).toBe('errorRateLimited:{"minutes":60}');
    expect(
      translateAuthMessage(t, 'Too many sign-up attempts. Please try again in 1 minute.')
    ).toBe('errorRateLimited:{"minutes":1}');
    expect(
      translateAuthMessage(
        t,
        'Account temporarily locked due to too many failed attempts. Try again in 1 minute.'
      )
    ).toBe('errorLocked:{"minutes":1}');
  });

  it('passes an unknown message through untouched', () => {
    expect(translateAuthMessage(t, 'Some GoTrue error')).toBe('Some GoTrue error');
  });
});

describe('translateAuthError', () => {
  it('translates a known message', () => {
    expect(translateAuthError(t, "Passwords don't match")).toBe('passwordsDontMatch');
  });

  it('replaces an unknown message with the generic line and reports the original', () => {
    const onUnknown = jest.fn();
    expect(translateAuthError(t, 'AuthApiError: raw gotrue sentence', onUnknown)).toBe(
      'errorUnexpected'
    );
    expect(onUnknown).toHaveBeenCalledWith('AuthApiError: raw gotrue sentence');
  });

  it('uses the caller-supplied fallback line for an unknown message', () => {
    expect(translateAuthError(t, 'raw', undefined, 'resetSaveFailed')).toBe('resetSaveFailed');
  });

  it('does not report a known message', () => {
    const onUnknown = jest.fn();
    translateAuthError(t, 'An unexpected error occurred', onUnknown);
    expect(onUnknown).not.toHaveBeenCalled();
  });
});

describe('answerOrError', () => {
  it('hands the answer over unchanged', async () => {
    const answer = { success: true };
    await expect(answerOrError(Promise.resolve(answer))).resolves.toBe(answer);
  });

  it.each([
    ['a lost connection', new TypeError('Failed to fetch')],
    ['a server error page', new Error('An unexpected response was received from the server.')],
    ['a rejection without an error', undefined],
  ])('turns %s into a sentence of ours, and logs the reason', async (_label, reason) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    const { error } = (await answerOrError(Promise.reject(reason))) as { error: string };

    expect(translateAuthMessage(t, error)).toBe('errorUnexpected');
    expect(JSON.stringify(warn.mock.calls)).toContain(String(reason));
  });
});
