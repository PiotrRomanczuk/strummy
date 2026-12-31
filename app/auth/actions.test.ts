/**
 * Auth Actions Tests
 *
 * Tests for authentication server actions: signIn, signUp,
 * resendVerificationEmail, and resetPassword with rate limiting
 */

import { SIGNUP_CLOSED_ERROR } from '@/lib/auth/registration.constants';
import { signIn, signUp, resendVerificationEmail, resetPassword } from './actions';
import { checkAuthRateLimit, clearAllAuthRateLimits } from '@/lib/auth/rate-limiter';
import {
  checkAccountLockout,
  recordFailedAttempt,
  resetFailedAttempts,
} from '@/lib/auth/account-lockout';

// Mock Supabase client
const mockSignInWithPassword = jest.fn();
const mockSignUp = jest.fn();
const mockResend = jest.fn();
const mockSendPasswordLink = jest.fn();

jest.mock('@/lib/auth/accounts', () => ({
  sendPasswordLink: (...args: unknown[]) => mockSendPasswordLink(...args),
}));

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signUp: mockSignUp,
      resend: mockResend,
    },
  })),
}));

/**
 * The admin client backs the invite gate: sign-up is refused unless a profile
 * is already waiting for that address. Shaped as the query chain the action
 * actually builds — .from().select().eq().is().is().limit(), once per column — so a change to
 * that chain fails here rather than silently returning undefined.
 */
const mockAdminLimit = jest.fn();
const mockAdminEq = jest.fn();
const mockAdminIs = jest.fn();

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({
    from: () => ({
      select: () => ({
        eq: (column: string, value: string) => {
          mockAdminEq(column, value);
          const is = (isColumn: string, isValue: null) => {
            mockAdminIs(isColumn, isValue);
            return { is, limit: mockAdminLimit };
          };
          return { is };
        },
      }),
    }),
  })),
}));

function mockAdminClaimable(rows: { id: string }[]) {
  mockAdminLimit.mockResolvedValue({ data: rows, error: null });
}

function mockAdminClaimableError(message: string) {
  mockAdminLimit.mockResolvedValue({ data: null, error: { message } });
}

// Mock Next.js headers
const mockHeaders = new Map<string, string>();
mockHeaders.set('x-forwarded-for', '192.168.1.1');
mockHeaders.set('origin', 'http://localhost:3000');

jest.mock('next/headers', () => ({
  headers: jest.fn(() => ({
    get: (key: string) => mockHeaders.get(key),
  })),
}));

// Mock rate limiter
jest.mock('@/lib/auth/rate-limiter', () => ({
  checkAuthRateLimit: jest.fn().mockResolvedValue({
    allowed: true,
    remaining: 4,
    resetTime: Date.now() + 3600000,
  }),
  clearAllAuthRateLimits: jest.fn().mockResolvedValue(undefined),
  AUTH_RATE_LIMITS: {
    passwordReset: { maxAttempts: 5, windowMs: 60 * 60 * 1000 },
    login: { maxAttempts: 10, windowMs: 15 * 60 * 1000 },
    signup: { maxAttempts: 3, windowMs: 60 * 60 * 1000 },
    resendEmail: { maxAttempts: 3, windowMs: 60 * 60 * 1000 },
  },
}));

// Mock account lockout
jest.mock('@/lib/auth/account-lockout', () => ({
  checkAccountLockout: jest.fn().mockResolvedValue({ locked: false }),
  recordFailedAttempt: jest.fn().mockResolvedValue(undefined),
  resetFailedAttempts: jest.fn().mockResolvedValue(undefined),
}));

// Mock account actions (updateLastSignIn)
jest.mock('@/app/actions/account', () => ({
  updateLastSignIn: jest.fn().mockResolvedValue(undefined),
}));

describe('Auth Actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearAllAuthRateLimits();
    mockHeaders.set('x-forwarded-for', '192.168.1.1');
    mockHeaders.set('origin', 'http://localhost:3000');
  });

  describe('signIn', () => {
    const email = 'test@example.com';
    const password = 'password123';
    /** What the lock counts by: this address from this place. */
    const PLACE = `${email}:192.168.1.1`;

    beforeEach(() => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: '123' } },
        error: null,
      });
    });

    it('should successfully sign in', async () => {
      const result = await signIn(email, password);
      expect(result.success).toBe(true);
    });

    it('should validate input with SignInSchema', async () => {
      const result = await signIn('bad-email', 'pw');
      expect(result.error).toBeDefined();
      expect(mockSignInWithPassword).not.toHaveBeenCalled();
    });

    it('should check rate limit before signing in', async () => {
      await signIn(email, password);
      expect(checkAuthRateLimit).toHaveBeenCalledWith(expect.stringContaining(email), 'login');
    });

    it('counts an address the same however it was typed', async () => {
      await signIn('Test@Example.COM', password);
      expect(checkAuthRateLimit).toHaveBeenCalledWith('test@example.com:192.168.1.1', 'login');
    });

    it('should block when rate limited', async () => {
      (checkAuthRateLimit as jest.Mock).mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        resetTime: Date.now() + 900000,
        retryAfter: 900,
      });

      const result = await signIn(email, password);
      expect(result.error).toContain('Too many login attempts');
      expect(result.rateLimited).toBe(true);
      expect(mockSignInWithPassword).not.toHaveBeenCalled();
    });

    it('should check account lockout', async () => {
      await signIn(email, password);
      expect(checkAccountLockout).toHaveBeenCalledWith(PLACE);
    });

    it('should block when account is locked', async () => {
      (checkAccountLockout as jest.Mock).mockResolvedValueOnce({
        locked: true,
        retryAfterMs: 15 * 60 * 1000,
      });

      const result = await signIn(email, password);
      expect(result.error).toContain('Account temporarily locked');
      expect(result.locked).toBe(true);
      expect(mockSignInWithPassword).not.toHaveBeenCalled();
    });

    it('should increment failed attempts on auth error', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid login credentials' },
      });

      await signIn(email, password);
      expect(recordFailedAttempt).toHaveBeenCalledWith(PLACE);
    });

    // An outage or an unconfirmed address used to count as a failed attempt:
    // five tries and the person with the right password was locked out.
    it.each([
      ['the right password for an address not confirmed yet', 'Email not confirmed'],
      ['an auth server that does not answer', 'fetch failed'],
      ['the auth server refusing for a while', 'Request rate limit reached'],
      ['a deactivated account', 'User is banned'],
    ])('does not count %s towards the account lock', async (_label, message) => {
      mockSignInWithPassword.mockResolvedValue({ data: { user: null }, error: { message } });

      const result = await signIn(email, password);

      expect(result.error).toBeTruthy();
      expect(recordFailedAttempt).not.toHaveBeenCalled();
      expect(resetFailedAttempts).not.toHaveBeenCalled();
    });

    it('asks to confirm the address first, and marks the answer so the form can offer to resend', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: 'Email not confirmed' },
      });

      expect(await signIn(email, password)).toEqual({
        error: expect.stringContaining('Please confirm your email before signing in'),
        emailNotConfirmed: true,
      });
    });

    it('should reset failed attempts on success', async () => {
      await signIn(email, password);
      expect(resetFailedAttempts).toHaveBeenCalledWith(PLACE);
    });

    it('should show friendly message for invalid credentials', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid login credentials' },
      });

      const result = await signIn(email, password);
      expect(result.error).toContain('Invalid email or password');
    });
  });

  describe('signUp — invite-only', () => {
    const validArgs = ['John', 'Doe', 'john@example.com', 'Password123!', 'Password123!'] as const;

    it('refuses when no profile is waiting for that address', async () => {
      mockAdminClaimable([]);

      const result = await signUp(...validArgs);

      expect(result.error).toContain('invite-only');
      expect(mockSignUp).not.toHaveBeenCalled();
    });

    it('answers "invite-only" when the auth server takes no sign-ups, also for an added student', async () => {
      mockAdminClaimable([{ id: 'shadow-1' }]);
      mockSignUp.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Signups not allowed for this instance', code: 'signup_disabled' },
      });

      expect((await signUp(...validArgs)).error).toBe(SIGNUP_CLOSED_ERROR);
    });

    it('passes the sign-up of an added student on to the auth server, which decides', async () => {
      mockAdminClaimable([{ id: 'shadow-1' }]);
      mockSignUp.mockResolvedValue({
        data: { user: { id: 'user-1', identities: [{ id: 'i-1' }] }, session: null },
        error: null,
      });

      const result = await signUp(...validArgs);

      expect(mockSignUp).toHaveBeenCalled();
      expect(result.error).toBeUndefined();
    });

    it('counts only a profile with no account that is not deleted or anonymised', async () => {
      mockAdminClaimable([{ id: 'shadow-1' }]);
      mockSignUp.mockResolvedValue({
        data: { user: { id: 'user-1', identities: [{ id: 'i-1' }] }, session: null },
        error: null,
      });

      await signUp(...validArgs);

      expect(mockAdminIs).toHaveBeenCalledWith('user_id', null);
      expect(mockAdminIs).toHaveBeenCalledWith('deleted_at', null);
    });

    it('matches the invited address whatever its capitalisation', async () => {
      // invite_email is plain text stored lower-case; phones capitalise the
      // first letter, and that must not shut an invited student out.
      mockAdminClaimable([{ id: 'shadow-1' }]);
      mockSignUp.mockResolvedValue({
        data: { user: { id: 'user-1', identities: [{ id: 'i-1' }] }, session: null },
        error: null,
      });

      const result = await signUp(
        'John',
        'Doe',
        'John@Example.COM',
        'Password123!',
        'Password123!'
      );

      expect(mockAdminEq).toHaveBeenCalledWith('invite_email', 'john@example.com');
      expect(mockAdminEq).toHaveBeenCalledWith('email', 'john@example.com');
      expect(result.error).toBeUndefined();
    });

    it('fails closed when the lookup itself breaks', async () => {
      // An unreadable profiles table must not become an open door.
      mockAdminClaimableError('connection refused');

      const result = await signUp(...validArgs);

      expect(result.error).toContain('invite-only');
      expect(mockSignUp).not.toHaveBeenCalled();
    });
  });

  describe('signUp — order of checks', () => {
    const validArgs = ['John', 'Doe', 'john@example.com', 'Password123!', 'Password123!'] as const;

    it('refuses a request over the limit without looking up profiles', async () => {
      mockAdminClaimable([{ id: 'shadow-1' }]);
      (checkAuthRateLimit as jest.Mock).mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        resetTime: Date.now() + 3600000,
        retryAfter: 3600,
      });

      const result = await signUp(...validArgs);

      expect(checkAuthRateLimit).toHaveBeenCalledWith(
        expect.stringContaining('john@example.com'),
        'signup'
      );
      expect(result.error).toContain('Too many sign-up attempts');
      expect(mockAdminLimit).not.toHaveBeenCalled();
      expect(mockSignUp).not.toHaveBeenCalled();
    });

    it.each([
      ['an invalid address', ['John', 'Doe', 'not-an-email', 'Password123!', 'Password123!']],
      ['a weak password', ['John', 'Doe', 'john@example.com', 'short', 'short']],
      ['mismatched passwords', ['John', 'Doe', 'john@example.com', 'Password123!', 'Other1234!']],
    ] as const)(
      'refuses %s without looking up profiles or spending the limit',
      async (_label, args) => {
        mockAdminClaimable([{ id: 'shadow-1' }]);

        const result = await signUp(...args);

        expect(result.error).toBeDefined();
        expect(checkAuthRateLimit).not.toHaveBeenCalled();
        expect(mockAdminLimit).not.toHaveBeenCalled();
        expect(mockSignUp).not.toHaveBeenCalled();
      }
    );

    it('refuses a disposable address without looking up profiles', async () => {
      mockAdminClaimable([{ id: 'shadow-1' }]);

      const result = await signUp(
        'John',
        'Doe',
        'x@mailinator.com',
        'Password123!',
        'Password123!'
      );

      expect(result.error).toContain('Disposable');
      expect(mockAdminLimit).not.toHaveBeenCalled();
    });

    it('answers a refused request the same whether or not a profile is waiting', async () => {
      const refused = ['John', 'Doe', 'bad', 'Password123!', 'Password123!'] as const;

      mockAdminClaimable([]);
      const unknown = await signUp(...refused);
      mockAdminClaimable([{ id: 'shadow-1' }]);
      const known = await signUp(...refused);

      expect(known).toEqual(unknown);
    });

    it('answers an unknown address and a failed lookup identically', async () => {
      mockAdminClaimable([]);
      const unknown = await signUp(...validArgs);
      mockAdminClaimableError('connection refused');
      const failed = await signUp(...validArgs);

      expect(failed).toEqual(unknown);
      expect(mockSignUp).not.toHaveBeenCalled();
    });
  });

  describe('provider failures never reach the page', () => {
    const providerText = 'db connection reset at 10.0.0.5:5432';

    it('signIn answers a fixed sentence for an unrecognised provider error', async () => {
      mockSignInWithPassword.mockResolvedValue({ data: {}, error: { message: providerText } });
      const result = await signIn('test@example.com', 'Password123!');
      expect(result.error).toBe('An unexpected error occurred');
    });

    it('signUp answers a fixed sentence for an unrecognised provider error', async () => {
      mockAdminClaimable([{ id: 'shadow-1' }]);
      mockSignUp.mockResolvedValue({ data: {}, error: { message: providerText } });
      const result = await signUp(
        'John',
        'Doe',
        'john@example.com',
        'Password123!',
        'Password123!'
      );
      expect(result.error).toBe('An unexpected error occurred');
    });
  });

  it.each([
    ['signIn', () => signIn('ola@example.com', 'Password123!')],
    ['resendVerificationEmail', () => resendVerificationEmail('ola@example.com')],
    ['resetPassword', () => resetPassword('ola@example.com')],
  ])('%s says "try again", not "too many", when the limit was not checked', async (_name, ask) => {
    const unchecked = { allowed: false, remaining: 0, resetTime: 0, retryAfter: 60 };
    (checkAuthRateLimit as jest.Mock).mockResolvedValueOnce({ ...unchecked, isUnchecked: true });

    expect(await ask()).toMatchObject({
      error: 'Something went wrong. Try again in a moment.',
      rateLimited: false,
    });
  });

  describe('logs carry no e-mail address', () => {
    it('rate-limit and provider-failure logs never print the address', async () => {
      const printed: unknown[] = [];
      const capture = (...args: unknown[]) => void printed.push(...args);
      const warn = jest.spyOn(console, 'warn').mockImplementation(capture);
      const error = jest.spyOn(console, 'error').mockImplementation(capture);
      const limited = { allowed: false, remaining: 0, resetTime: Date.now(), retryAfter: 60 };
      (checkAuthRateLimit as jest.Mock).mockResolvedValueOnce(limited);
      (checkAuthRateLimit as jest.Mock).mockResolvedValueOnce(limited);
      mockSendPasswordLink.mockResolvedValue({ error: { message: 'boom' } });

      await signIn('leak@example.com', 'Password123!');
      await resendVerificationEmail('leak@example.com');
      await resetPassword('leak@example.com');

      warn.mockRestore();
      error.mockRestore();
      expect(printed.length).toBeGreaterThan(0);
      expect(JSON.stringify(printed.map(String))).not.toContain('leak@example.com');
    });
  });

  describe('resendVerificationEmail', () => {
    beforeEach(() => {
      mockResend.mockResolvedValue({ error: null });
    });

    it('should successfully resend email', async () => {
      const result = await resendVerificationEmail('test@example.com');
      expect(result.success).toBe(true);
    });

    it('should check rate limit with resendEmail key', async () => {
      await resendVerificationEmail('test@example.com');
      expect(checkAuthRateLimit).toHaveBeenCalledWith(
        expect.stringContaining('test@example.com'),
        'resendEmail'
      );
    });

    it('should block when rate limited', async () => {
      (checkAuthRateLimit as jest.Mock).mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        resetTime: Date.now() + 3600000,
        retryAfter: 3600,
      });

      const result = await resendVerificationEmail('test@example.com');
      expect(result.error).toContain('Too many resend attempts');
      expect(mockResend).not.toHaveBeenCalled();
    });

    it('should handle Supabase errors', async () => {
      mockResend.mockResolvedValue({
        error: { message: 'Email rate limit exceeded' },
      });

      const result = await resendVerificationEmail('test@example.com');
      expect(result.error).toBe('An unexpected error occurred');
    });

    it('refuses an invalid address without calling Supabase', async () => {
      const result = await resendVerificationEmail('not-an-email');
      expect(result.error).toBe('Valid email required');
      expect(mockResend).not.toHaveBeenCalled();
      expect(checkAuthRateLimit).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    beforeEach(() => {
      mockSendPasswordLink.mockResolvedValue({ error: null });
    });

    it('should successfully send password reset email', async () => {
      const result = await resetPassword('test@example.com');
      expect(result).toEqual({ success: true });
    });

    it('asks for a link that opens the form itself, in any browser', async () => {
      await resetPassword('test@example.com');
      expect(mockSendPasswordLink.mock.calls).toEqual([
        ['test@example.com', 'http://localhost:3000/reset-password'],
      ]);
    });

    it('should check rate limit before sending email', async () => {
      await resetPassword('test@example.com');
      expect(checkAuthRateLimit).toHaveBeenCalledWith(
        expect.stringContaining('test@example.com'),
        'passwordReset'
      );
    });

    it('should block request when rate limit exceeded', async () => {
      (checkAuthRateLimit as jest.Mock).mockResolvedValueOnce({
        allowed: false,
        remaining: 0,
        resetTime: Date.now() + 3600000,
        retryAfter: 3600,
      });

      const result = await resetPassword('test@example.com');
      expect(result.error).toContain('Too many password reset attempts');
      expect(result.rateLimited).toBe(true);
      expect(mockSendPasswordLink).not.toHaveBeenCalled();
    });

    it('should handle missing origin header', async () => {
      mockHeaders.delete('origin');
      const result = await resetPassword('test@example.com');
      expect(result.error).toContain('Configuration error');
    });

    it('should handle Supabase errors', async () => {
      mockSendPasswordLink.mockResolvedValue({
        error: { message: 'Invalid email format' },
      });

      const result = await resetPassword('test@example.com');
      expect(result.error).toBe('An unexpected error occurred');
    });

    it('refuses an invalid address without calling Supabase', async () => {
      const result = await resetPassword('not-an-email');
      expect(result.error).toBe('Valid email required');
      expect(mockSendPasswordLink).not.toHaveBeenCalled();
      expect(checkAuthRateLimit).not.toHaveBeenCalled();
    });
  });
});
