/**
 * The account actions where the real auth server cannot be used: limits that
 * must refuse before anything else runs, an auth server or database that does
 * not answer, and the sentence each of them becomes. Signing in, the account
 * lock, closed sign-up and the two mails are proven on the real server:
 * actions.rls.test.ts.
 */

import { signIn, signUp, resendVerificationEmail, resetPassword } from './actions';
import { checkAuthRateLimit } from '@/lib/auth/rate-limiter';
import { recordFailedAttempt, resetFailedAttempts } from '@/lib/auth/account-lockout';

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
 * is already waiting for that address. Which profiles count is proven on real
 * rows in actions.rls.test.ts; here the lookup only answers or fails.
 */
const mockAdminLimit = jest.fn();

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => {
    const filters = { eq: () => filters, is: () => filters, limit: mockAdminLimit };
    return { from: () => ({ select: () => filters }) };
  }),
}));

function mockAdminClaimable(rows: { id: string }[]) {
  mockAdminLimit.mockResolvedValue({ data: rows, error: null });
}

function mockAdminClaimableError(message: string) {
  mockAdminLimit.mockResolvedValue({ data: null, error: { message } });
}

const mockHeaders = new Map<string, string>();

jest.mock('next/headers', () => ({
  headers: jest.fn(() => ({
    get: (key: string) => mockHeaders.get(key),
  })),
}));

jest.mock('@/lib/auth/rate-limiter', () => ({
  checkAuthRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 4, resetTime: 0 }),
}));

jest.mock('@/lib/auth/account-lockout', () => ({
  checkAccountLockout: jest.fn().mockResolvedValue({ locked: false }),
  recordFailedAttempt: jest.fn().mockResolvedValue(undefined),
  resetFailedAttempts: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/app/actions/account', () => ({
  updateLastSignIn: jest.fn().mockResolvedValue(undefined),
}));

/**
 * The next check refuses this caller at this operation and lets any other
 * through, so an action that asks about the wrong one is not stopped.
 */
function overLimit(caller: string, operation: string, retryAfter: number) {
  (checkAuthRateLimit as jest.Mock).mockImplementationOnce(async (who: string, what: string) => ({
    allowed: who !== caller || what !== operation,
    remaining: 0,
    resetTime: 0,
    retryAfter,
  }));
}

describe('Auth Actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHeaders.set('x-forwarded-for', '192.168.1.1');
    mockHeaders.set('origin', 'http://localhost:3000');
  });

  describe('signIn', () => {
    const email = 'test@example.com';
    const password = 'password123';

    beforeEach(() => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: '123' } },
        error: null,
      });
    });

    it('should validate input with SignInSchema', async () => {
      const result = await signIn('bad-email', 'pw');
      expect(result.error).toBeDefined();
      expect(mockSignInWithPassword).not.toHaveBeenCalled();
    });

    it.each([
      ['as it is stored', email],
      ['with capitals', 'Test@Example.COM'],
    ])('refuses an address over the limit, typed %s', async (_how, typed) => {
      overLimit(`${email}:192.168.1.1`, 'login', 900);

      const result = await signIn(typed, password);

      expect(result.error).toContain('Too many login attempts');
      expect(result.error).toContain('15 minutes');
      expect(result.rateLimited).toBe(true);
      expect(mockSignInWithPassword).not.toHaveBeenCalled();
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
  });

  describe('signUp', () => {
    const validArgs = ['John', 'Doe', 'john@example.com', 'Password123!', 'Password123!'] as const;

    it('fails closed when the lookup itself breaks', async () => {
      // An unreadable profiles table must not become an open door.
      mockAdminClaimableError('connection refused');

      const result = await signUp(...validArgs);

      expect(result.error).toContain('invite-only');
      expect(mockSignUp).not.toHaveBeenCalled();
    });

    it('refuses a request over the limit without looking up profiles', async () => {
      mockAdminClaimable([{ id: 'shadow-1' }]);
      overLimit('john@example.com:192.168.1.1', 'signup', 3600);

      const result = await signUp(...validArgs);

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

    it('should block when rate limited', async () => {
      overLimit('test@example.com:192.168.1.1', 'resendEmail', 3600);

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

    it('asks for a link that opens the form itself, in any browser', async () => {
      await resetPassword('test@example.com');
      expect(mockSendPasswordLink.mock.calls).toEqual([
        ['test@example.com', 'http://localhost:3000/reset-password'],
      ]);
    });

    it('should block request when rate limit exceeded', async () => {
      overLimit('test@example.com:192.168.1.1', 'passwordReset', 3600);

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
