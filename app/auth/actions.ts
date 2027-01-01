'use server';

import { createClient } from '@/lib/supabase/server';
import { headers } from 'next/headers';
import { checkAuthRateLimit, type RateLimitResult } from '@/lib/auth/rate-limiter';
import { ForgotPasswordSchema, SignInSchema } from '@/schemas/AuthSchema';
import { checkSignUpGate, validateSignUpInput } from '@/lib/auth/signup-gate';
import { SIGNUP_CLOSED_ERROR } from '@/lib/auth/registration.constants';
import {
  checkAccountLockout,
  recordFailedAttempt,
  resetFailedAttempts,
} from '@/lib/auth/account-lockout';
import { updateLastSignIn } from '@/app/actions/account';
import {
  logSigninSuccess,
  logSigninFailure,
  logSigninLocked,
  logSigninRateLimited,
  logResendVerification,
  logPasswordResetRequested,
  logPasswordResetFailed,
  logSignupAttempt,
  logSignupSuccess,
  logSignupFailure,
} from '@/lib/auth/auth-event-logger';
import { sendPasswordLink } from '@/lib/auth/accounts';
import { RESET_PASSWORD_PATH } from '@/lib/auth/recovery-session';
import { createLogger } from '@/lib/logger';
import { normalizeEmail } from '@/lib/services/profile-email-lookup';

// No address in any message or context: the auth_events log keeps who tried.
const log = createLogger('auth');

/**
 * What the forms show when the auth provider fails in a way they have no
 * message for. The provider's own text goes to the logs, never to the page
 * (`docs/BACKEND_STANDARDS.md` rule 5); the forms translate this sentence
 * (`components/auth/auth-messages.helpers.ts`).
 */
const UNEXPECTED_ERROR = 'An unexpected error occurred';
/** The database did not answer: nothing the person did, and the next try may work. */
const TRY_AGAIN = 'Something went wrong. Try again in a moment.';

/** One person's attempts from one place, however the address was typed. */
async function getClientIdentifier(email: string): Promise<string> {
  const headersList = await headers();
  const forwarded = headersList.get('x-forwarded-for');
  const ip = forwarded?.split(',')[0].trim() || headersList.get('x-real-ip') || 'unknown';
  return `${normalizeEmail(email)}:${ip}`;
}

function rateLimitError(operation: string, { retryAfter = 60, isUnchecked }: RateLimitResult) {
  // Unchecked: the limiter logged why.
  if (!isUnchecked) log.warn('Rate limit exceeded', { operation, retryAfter });
  const minutes = Math.ceil(retryAfter / 60);
  const tooMany = `Too many ${operation} attempts. Please try again in ${minutes} minute${minutes !== 1 ? 's' : ''}.`;
  return { error: isUnchecked ? TRY_AGAIN : tooMany, rateLimited: !isUnchecked, retryAfter };
}

/**
 * What a refused sign-in answers. Only a wrong password counts towards the
 * account lock (per address and place, and per address in all places): an auth server that
 * is down, or the right password for an address not confirmed yet, would
 * otherwise lock the person out for 30 minutes.
 */
async function signInRefusal(email: string, identifier: string, message: string) {
  logSigninFailure(email, message);

  if (message === 'Invalid login credentials') {
    await recordFailedAttempt(identifier);
    return {
      error:
        'Invalid email or password. If you haven\'t set a password yet, please use "Forgot password?" to create one.',
    };
  }
  if (message === 'Email not confirmed') {
    return {
      error:
        'Please confirm your email before signing in — check your inbox (and spam) for the confirmation link.',
      emailNotConfirmed: true,
    };
  }
  return { error: UNEXPECTED_ERROR };
}

export async function signIn(email: string, password: string) {
  const parsed = SignInSchema.safeParse({ email, password });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  // Rate limiting
  const identifier = await getClientIdentifier(email);
  const rateLimit = await checkAuthRateLimit(identifier, 'login');
  if (!rateLimit.allowed) {
    if (!rateLimit.isUnchecked) logSigninRateLimited(email);
    return rateLimitError('login', rateLimit);
  }

  // Account lockout check
  const lockout = await checkAccountLockout(identifier);
  if (lockout.locked) {
    logSigninLocked(email);
    const minutes = Math.ceil((lockout.retryAfterMs ?? 0) / 60000);
    return {
      error: `Account temporarily locked due to too many failed attempts. Try again in ${minutes} minute${minutes !== 1 ? 's' : ''}.`,
      locked: true,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) return signInRefusal(email, identifier, error.message);

  if (data.user) {
    await resetFailedAttempts(identifier);
    await updateLastSignIn(data.user.id);
    logSigninSuccess(email, data.user.id);

    // Sign-in is single-step (D-06: MFA removed). No challenge branch.
    return { success: true };
  }

  return { error: UNEXPECTED_ERROR };
}

function signUpErrorMessage(message: string): string {
  // The auth server takes no sign-ups at all ([auth] enable_signup = false).
  if (message.includes('Signups not allowed')) return SIGNUP_CLOSED_ERROR;
  if (message.includes('already registered') || message.includes('already been registered')) {
    return 'This email already has an account or a pending invitation. If you were invited, check your email for the invitation link — otherwise sign in or use "Forgot Password" to reset your password.';
  }
  return UNEXPECTED_ERROR;
}

export async function signUp(
  firstName: string,
  lastName: string,
  email: string,
  password: string,
  confirmPassword: string
) {
  // Shape first (no database), then the rate limit, then the lookup: a flood of
  // well-formed requests never reaches the profile lookup, and a typo does not
  // spend one of the caller's sign-up attempts.
  const input = { firstName, lastName, email, password, confirmPassword };
  const invalid = validateSignUpInput(input);
  if (invalid) return invalid;

  const identifier = await getClientIdentifier(email);
  const rateLimit = await checkAuthRateLimit(identifier, 'signup');
  if (!rateLimit.allowed) return rateLimitError('sign-up', rateLimit);

  const refusal = await checkSignUpGate(input);
  if (refusal) return refusal;

  logSignupAttempt(email);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        first_name: firstName,
        last_name: lastName,
      },
    },
  });

  if (error) {
    logSignupFailure(email, error.message);
    return { error: signUpErrorMessage(error.message) };
  }

  // Shadow user detection: identities array is empty for admin-created accounts
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    logSignupFailure(email, 'Shadow user conflict');
    return {
      error:
        'This email is associated with an invitation. Please check your email for the invitation link, or use "Forgot Password" to claim your account.',
    };
  }

  if (data.user) {
    // email_status: Supabase sends confirmation email if confirmations are enabled
    const emailConfirmEnabled = !data.user.email_confirmed_at;
    logSignupSuccess(email, data.user.id, emailConfirmEnabled ? 'sent' : 'skipped');
    return { success: true };
  }

  return { error: UNEXPECTED_ERROR };
}

export async function resendVerificationEmail(email: string) {
  // Shape first, as in signUp: only a real address is recorded as an attempt.
  const parsed = ForgotPasswordSchema.safeParse({ email });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const identifier = await getClientIdentifier(email);
  const rateLimit = await checkAuthRateLimit(identifier, 'resendEmail');
  if (!rateLimit.allowed) return rateLimitError('resend', rateLimit);

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
  });

  if (error) {
    logResendVerification(email, false, error.message);
    return { error: UNEXPECTED_ERROR };
  }

  logResendVerification(email, true);
  return { success: true };
}

export async function resetPassword(email: string) {
  const parsed = ForgotPasswordSchema.safeParse({ email });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const identifier = await getClientIdentifier(email);
  const rateLimit = await checkAuthRateLimit(identifier, 'passwordReset');

  if (!rateLimit.allowed) return rateLimitError('password reset', rateLimit);

  const headersList = await headers();
  const origin = headersList.get('origin') || process.env.NEXT_PUBLIC_SITE_URL;

  if (!origin) {
    log.error('Could not determine origin for password reset redirect', undefined, {
      action: 'resetPassword',
    });
    return { error: 'Configuration error: Could not determine site origin' };
  }

  // Straight to the form, which reads the session from the link: the mail is
  // often opened on another device. While the address is not on the auth
  // server's allow-list the link lands on the site URL, and
  // `RecoveryLinkForwarder` takes it to the form.
  const { error } = await sendPasswordLink(email, `${origin}${RESET_PASSWORD_PATH}`);

  if (error) {
    log.error('Password reset failed', error, { action: 'resetPassword' });
    logPasswordResetFailed(email, error.message);
    return { error: UNEXPECTED_ERROR };
  }

  logPasswordResetRequested(email);
  return { success: true };
}
