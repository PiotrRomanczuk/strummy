/**
 * OAuth Callback Route Tests
 *
 * Tests for app/auth/callback/route.ts — the Supabase OAuth callback handler
 * that exchanges an auth code for a session and redirects the user.
 *
 * Covers:
 *  - Happy path: valid code → session created → redirects to /dashboard
 *  - Happy path: `next` param is respected on successful auth
 *  - New user with no role → redirected to /onboarding
 *  - Existing user with role → skips onboarding, goes to `next`
 *  - x-forwarded-host header respected in non-local environments
 *  - Missing code → redirects to /auth/auth-code-error
 *  - Supabase exchangeCodeForSession error → redirects to /auth/auth-code-error
 *  - Security: open redirect is blocked (external `next` values ignored)
 */

import { GET } from './route';

// ── next/server override ──────────────────────────────────────────────────────
// The global jest.setup.js mocks next/server without a working `redirect`.
// We override it here so NextResponse.redirect returns a real Response with a
// Location header that we can inspect in assertions.
// Minimal Response-like class that works in the Node test environment
// (global `Response` is not available without a fetch polyfill).
class MockResponse {
  status: number;
  private _headers: Record<string, string>;
  constructor(_body: null, init: { status: number; headers: Record<string, string> }) {
    this.status = init.status;
    this._headers = init.headers;
  }
  get headers() {
    return { get: (key: string) => this._headers[key] ?? null };
  }
}

jest.mock('next/server', () => ({
  NextResponse: {
    redirect: (url: string | URL) => {
      const location = url instanceof URL ? url.toString() : url;
      return new MockResponse(null, { status: 307, headers: { Location: location } });
    },
    json: (data: unknown, init?: { status?: number }) =>
      new MockResponse(null, {
        status: init?.status ?? 200,
        headers: { 'Content-Type': 'application/json', body: JSON.stringify(data) },
      }),
  },
  NextRequest: class {
    url: string;
    method: string;
    headers: Headers;
    nextUrl: URL;
    constructor(url: string, init?: RequestInit) {
      this.url = url;
      this.method = init?.method ?? 'GET';
      this.headers = new Headers(init?.headers as HeadersInit);
      this.nextUrl = new URL(url);
    }
  },
}));

// ── Supabase mock ────────────────────────────────────────────────────────────

const mockExchangeCodeForSession = jest.fn();
const mockGetUser = jest.fn();
const mockGetSession = jest.fn();
const mockFrom = jest.fn();
const mockUpdateUser = jest.fn().mockResolvedValue({ error: null });

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        exchangeCodeForSession: mockExchangeCodeForSession,
        getUser: mockGetUser,
        getSession: mockGetSession,
        updateUser: mockUpdateUser,
      },
      from: mockFrom,
    })
  ),
}));

// ── Account action mock ──────────────────────────────────────────────────────

const mockUpdateLastSignIn = jest.fn().mockResolvedValue(undefined);

jest.mock('@/app/actions/account', () => ({
  updateLastSignIn: (...args: unknown[]) => mockUpdateLastSignIn(...args),
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

function buildRequest(
  params: Record<string, string>,
  headers: Record<string, string> = {}
): Request {
  const url = new URL('http://localhost:3000/auth/callback');
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  // Return a plain object that exposes .url — the native Request constructor
  // doesn't reliably expose .url in the Jest/JSDOM test environment.
  return {
    url: url.toString(),
    method: 'GET',
    headers: new Headers(headers),
    nextUrl: url,
  } as unknown as Request;
}

function redirectLocationOf(response: {
  status: number;
  headers: { get: (k: string) => string | null };
}): string {
  return response.headers.get('Location') ?? response.headers.get('location') ?? '';
}

/** An access token whose `amr` claim says how the session was created. */
function tokenWithAmr(method: string): string {
  const payload = Buffer.from(JSON.stringify({ amr: [{ method, timestamp: 1 }] })).toString(
    'base64url'
  );
  return `header.${payload}.signature`;
}

function sessionFrom(method: string) {
  return { data: { session: { access_token: tokenWithAmr(method) } }, error: null };
}

/** Sets up mocks for a user that already has a role (teacher). */
function mockAuthenticatedUserWithRole(userId = 'user-abc') {
  mockExchangeCodeForSession.mockResolvedValue({ error: null });
  mockGetUser.mockResolvedValue({
    data: { user: { id: userId } },
    error: null,
  });
  mockFrom.mockReturnValue({
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({
      data: { is_student: false, is_teacher: true, is_admin: false },
      error: null,
    }),
  });
}

/** Sets up mocks for a brand-new user with no role. */
function mockNewUserWithoutRole(userId = 'new-user-xyz') {
  mockExchangeCodeForSession.mockResolvedValue({ error: null });
  mockGetUser.mockResolvedValue({
    data: { user: { id: userId } },
    error: null,
  });
  mockFrom.mockReturnValue({
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({
      data: { is_student: false, is_teacher: false, is_admin: false },
      error: null,
    }),
  });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('GET /auth/callback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NODE_ENV = 'development';
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  // ── Password reset ──────────────────────────────────────────────────────────

  it('sends a session from a reset link to /reset-password', async () => {
    mockAuthenticatedUserWithRole();
    mockExchangeCodeForSession.mockResolvedValue(sessionFrom('recovery'));

    const response = await GET(buildRequest({ code: 'valid-code' }));

    expect(redirectLocationOf(response)).toBe('http://localhost:3000/reset-password');
  });

  it('reaches /reset-password even for an account without a role yet', async () => {
    mockNewUserWithoutRole();
    mockExchangeCodeForSession.mockResolvedValue(sessionFrom('recovery'));

    const response = await GET(buildRequest({ code: 'valid-code' }));

    expect(redirectLocationOf(response)).toBe('http://localhost:3000/reset-password');
  });

  // The link works once. Whoever opened it and left the form is still signed in
  // by it, and opening the mail again used to end on "this link didn't work".
  it.each([
    ['the auth server says the link was used', { error: 'access_denied' }, null],
    ['the code cannot be exchanged', { code: 'spent' }, { message: 'no verifier', status: 400 }],
  ])(
    'brings a reset link opened again back to the form when %s',
    async (_case, params, exchangeError) => {
      mockExchangeCodeForSession.mockResolvedValue({ data: null, error: exchangeError });
      mockGetSession.mockResolvedValue(sessionFrom('recovery'));

      const response = await GET(buildRequest(params as Record<string, string>));

      // A fragment of its own, or the browser carries the auth server's #error over.
      expect(redirectLocationOf(response)).toBe('http://localhost:3000/reset-password#again');
    }
  );

  it('shows the dead-link page when the person signed in here did not come by a reset link', async () => {
    // A shared computer: the form would set a new password for the wrong account.
    mockGetSession.mockResolvedValue(sessionFrom('password'));

    const response = await GET(buildRequest({ error: 'access_denied' }));

    expect(redirectLocationOf(response)).toBe('http://localhost:3000/auth/auth-code-error');
  });

  it('sends any other sign-in where it asked to go, not to the reset form', async () => {
    mockAuthenticatedUserWithRole();
    mockExchangeCodeForSession.mockResolvedValue(sessionFrom('oauth'));

    const response = await GET(buildRequest({ code: 'valid-code', next: '/dashboard/songs' }));

    expect(redirectLocationOf(response)).toBe('http://localhost:3000/dashboard/songs');
  });

  // ── Happy paths ─────────────────────────────────────────────────────────────

  it('redirects to /dashboard when code is valid and user has a role', async () => {
    mockAuthenticatedUserWithRole();
    const req = buildRequest({ code: 'valid-code' });

    const response = await GET(req);

    expect(response.status).toBe(307);
    expect(redirectLocationOf(response)).toBe('http://localhost:3000/dashboard');
  });

  it('respects the `next` query param on successful auth', async () => {
    mockAuthenticatedUserWithRole();
    const req = buildRequest({ code: 'valid-code', next: '/dashboard/songs?tab=mine' });

    const response = await GET(req);

    expect(response.status).toBe(307);
    expect(redirectLocationOf(response)).toBe('http://localhost:3000/dashboard/songs?tab=mine');
  });

  it('keeps the password-reset target sent by the reset email', async () => {
    mockAuthenticatedUserWithRole();
    const req = buildRequest({ code: 'valid-code', next: '/reset-password' });

    const response = await GET(req);

    expect(redirectLocationOf(response)).toBe('http://localhost:3000/reset-password');
  });

  it('calls updateLastSignIn with the user id after successful exchange', async () => {
    mockAuthenticatedUserWithRole('uid-42');
    const req = buildRequest({ code: 'valid-code' });

    await GET(req);

    expect(mockUpdateLastSignIn).toHaveBeenCalledWith('uid-42');
  });

  // ── Onboarding ──────────────────────────────────────────────────────────────

  it('redirects new users (no role) to /onboarding', async () => {
    mockNewUserWithoutRole();
    const req = buildRequest({ code: 'valid-code' });

    const response = await GET(req);

    expect(response.status).toBe(307);
    expect(redirectLocationOf(response)).toContain('/onboarding');
  });

  it('sends a user whose profile cannot be read where they asked to go, not to onboarding', async () => {
    mockAuthenticatedUserWithRole();
    mockFrom.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: null,
        error: { message: 'connection reset', code: '08006' },
      }),
    });
    const req = buildRequest({ code: 'valid-code' });

    const response = await GET(req);

    expect(redirectLocationOf(response)).toBe('http://localhost:3000/dashboard');
  });

  it('sends a user with no profile row yet to onboarding', async () => {
    mockAuthenticatedUserWithRole();
    mockFrom.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    });

    const response = await GET(buildRequest({ code: 'valid-code' }));

    expect(redirectLocationOf(response)).toContain('/onboarding');
  });

  // ── Error paths ─────────────────────────────────────────────────────────────

  it('redirects to /auth/auth-code-error when `code` param is missing', async () => {
    const req = buildRequest({});

    const response = await GET(req);

    expect(response.status).toBe(307);
    expect(redirectLocationOf(response)).toBe('http://localhost:3000/auth/auth-code-error');
  });

  it('redirects to /auth/auth-code-error when Supabase returns an error', async () => {
    mockExchangeCodeForSession.mockResolvedValue({
      error: { message: 'Invalid auth code', status: 400 },
    });
    const req = buildRequest({ code: 'bad-code' });

    const response = await GET(req);

    expect(response.status).toBe(307);
    expect(redirectLocationOf(response)).toBe('http://localhost:3000/auth/auth-code-error');
  });

  // ── x-forwarded-host (production / load balancer) ───────────────────────────

  it('uses x-forwarded-host in non-local environments', async () => {
    process.env.NODE_ENV = 'production';
    mockAuthenticatedUserWithRole();
    const req = buildRequest(
      { code: 'valid-code', next: '/dashboard' },
      { 'x-forwarded-host': 'strummy.online' }
    );

    const response = await GET(req);

    expect(response.status).toBe(307);
    expect(redirectLocationOf(response)).toBe('https://strummy.online/dashboard');
  });

  it.each([
    ['a production build served without TLS keeps http', 'http', 'http://localhost:3300/dashboard'],
    [
      'a proxy chain uses the scheme the visitor used',
      'https, http',
      'https://localhost:3300/dashboard',
    ],
    ['an unknown scheme falls back to https', 'ftp', 'https://localhost:3300/dashboard'],
  ])('%s', async (_case, proto, expected) => {
    process.env.NODE_ENV = 'production';
    mockAuthenticatedUserWithRole();
    const req = buildRequest(
      { code: 'valid-code', next: '/dashboard' },
      { 'x-forwarded-host': 'localhost:3300', 'x-forwarded-proto': proto }
    );

    expect(redirectLocationOf(await GET(req))).toBe(expected);
  });

  it('sends a new user without a role to onboarding on the scheme they used', async () => {
    process.env.NODE_ENV = 'production';
    mockNewUserWithoutRole();
    const req = buildRequest(
      { code: 'valid-code' },
      { 'x-forwarded-host': 'localhost:3300', 'x-forwarded-proto': 'http' }
    );

    expect(redirectLocationOf(await GET(req))).toBe('http://localhost:3300/onboarding');
  });

  // ── Security ────────────────────────────────────────────────────────────────

  it.each(['@evil.com', '//evil.com', 'https://evil.com', '/\\evil.com', '/sign-out'])(
    'falls back to /dashboard on the same host for next=%s',
    async (next) => {
      mockAuthenticatedUserWithRole();
      const response = await GET(buildRequest({ code: 'valid-code', next }));

      const location = new URL(redirectLocationOf(response));
      expect(location.host).toBe('localhost:3000');
      expect(location.pathname).toBe('/dashboard');
    }
  );

  it('keeps the forwarded host when `next` is not a same-origin path', async () => {
    process.env.NODE_ENV = 'production';
    mockAuthenticatedUserWithRole();
    const req = buildRequest(
      { code: 'valid-code', next: '@evil.com' },
      { 'x-forwarded-host': 'strummy.online' }
    );

    const response = await GET(req);

    expect(redirectLocationOf(response)).toBe('https://strummy.online/dashboard');
  });

  // ── Invited student signing in with Google ──────────────────────────────────

  describe('an invite still waiting for a password', () => {
    const invitee = (providers: string[]) => {
      mockAuthenticatedUserWithRole();
      mockGetUser.mockResolvedValue({
        data: {
          user: {
            id: 'user-abc',
            user_metadata: { password_pending: true },
            identities: providers.map((provider) => ({ provider })),
          },
        },
        error: null,
      });
    };

    beforeEach(() => mockUpdateUser.mockClear());

    it('comes off when the student signs in with Google', async () => {
      invitee(['email', 'google']);
      const response = await GET(buildRequest({ code: 'valid-code' }));
      expect(mockUpdateUser).toHaveBeenCalledWith({ data: { password_pending: false } });
      expect(redirectLocationOf(response)).toBe('http://localhost:3000/dashboard');
    });

    it('stays for an e-mail-only account, which still has to choose a password', async () => {
      invitee(['email']);
      await GET(buildRequest({ code: 'valid-code' }));
      expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it('still signs the student in when it cannot be cleared', async () => {
      invitee(['google']);
      mockUpdateUser.mockResolvedValueOnce({ error: { message: 'refused' } });
      const response = await GET(buildRequest({ code: 'valid-code' }));
      expect(redirectLocationOf(response)).toBe('http://localhost:3000/dashboard');
    });
  });
});
