/**
 * @jest-environment node
 *
 * The options of lib/auth/withApiAuth.ts: a list of roles, the demo-account
 * block on mutating methods, the API-key opt-in and the 500 for anything that
 * throws. `authenticateRequest` and `loadAuthedProfile` are mocked; `hasRole`,
 * `isDemoMutationBlocked` and Next's `unstable_rethrow` are real.
 */
import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { authenticateRequest, type AuthResult } from '@/lib/auth/api-auth';
import { loadAuthedProfile, type AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { logger } from '@/lib/logger';
import { withApiAuth, type WithApiAuthOptions } from './withApiAuth';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn() },
  generateRequestId: () => 'req-generated',
  runWithRequestContext: (_context: unknown, fn: () => unknown) => fn(),
}));

// jest.setup.js stubs next/navigation; the real redirect() throws Next's control-flow error.
const { redirect } = jest.requireActual<typeof import('next/navigation')>('next/navigation');

const USER = { id: 'auth-id-1' } as User;
const KEY_NOT_ACCEPTED = { error: 'API keys are not accepted on this endpoint' };

type Who = Partial<AuthedProfile['roles']> & { isDevelopment?: boolean; isActive?: boolean };

function signedIn(who: Who = {}, via: AuthResult['via'] = 'session') {
  const { isDevelopment = false, isActive = true, ...roles } = who;
  jest.mocked(authenticateRequest).mockResolvedValue({ user: USER, status: 200, via });
  jest.mocked(loadAuthedProfile).mockResolvedValue({
    user: USER,
    profileId: 'profile-1',
    roles: { isAdmin: false, isTeacher: false, isStudent: false, ...roles },
    flags: { isParent: false, isDevelopment },
    isActive,
  });
}

const handler = jest.fn(async () => NextResponse.json({ ok: true }));
const call = (method = 'GET', options?: WithApiAuthOptions) =>
  withApiAuth(new Request('http://localhost/api/thing?q=1', { method }), handler, options);

async function expectRefused(response: Response, body: { error: string }) {
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual(body);
  expect(handler).not.toHaveBeenCalled();
}

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.DEMO_WRITES_ENABLED;
});

describe('requiredRole as a list', () => {
  it.each<[string, Who, number]>([
    ['a teacher', { isTeacher: true }, 200],
    ['an admin', { isAdmin: true }, 200],
    ['a student', { isStudent: true }, 403],
  ])('admin-or-teacher route lets %s → %i', async (_label, who, status) => {
    signedIn(who);
    const response = await call('GET', { requiredRole: ['admin', 'teacher'] });
    expect(response.status).toBe(status);
    expect(handler).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
  });

  it('answers a missing role with a plain Forbidden', async () => {
    signedIn({ isStudent: true });
    await expectRefused(await call('GET', { requiredRole: 'admin' }), { error: 'Forbidden' });
  });

  it('admits nobody when the list is empty', async () => {
    signedIn({ isAdmin: true, isTeacher: true, isStudent: true });
    await expectRefused(await call('GET', { requiredRole: [] }), { error: 'Forbidden' });
  });
});

describe('demo accounts', () => {
  const demoRefusal = { error: TEST_ACCOUNT_MUTATION_ERROR };

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('are refused on %s by default', async (method) => {
    signedIn({ isTeacher: true, isDevelopment: true });
    await expectRefused(await call(method), demoRefusal);
  });

  it.each(['GET', 'HEAD'])('may read with %s', async (method) => {
    signedIn({ isTeacher: true, isDevelopment: true });
    expect((await call(method)).status).toBe(200);
  });

  it('may call a POST that opts out with blockDemo: false', async () => {
    signedIn({ isTeacher: true, isDevelopment: true });
    expect((await call('POST', { blockDemo: false })).status).toBe(200);
  });

  it('are refused on a GET that opts in with blockDemo: true', async () => {
    signedIn({ isTeacher: true, isDevelopment: true });
    await expectRefused(await call('GET', { blockDemo: true }), demoRefusal);
  });

  it('may write when DEMO_WRITES_ENABLED=true', async () => {
    process.env.DEMO_WRITES_ENABLED = 'true';
    signedIn({ isTeacher: true, isDevelopment: true });
    expect((await call('DELETE')).status).toBe(200);
  });

  it('do not affect real accounts', async () => {
    signedIn({ isTeacher: true });
    expect((await call('POST')).status).toBe(200);
  });
});

describe('API keys', () => {
  it('are refused unless the route sets allowApiKey, before the profile is read', async () => {
    signedIn({ isTeacher: true }, 'api-key');
    await expectRefused(await call(), KEY_NOT_ACCEPTED);
    expect(loadAuthedProfile).not.toHaveBeenCalled();
  });

  it('reach the handler on a route with allowApiKey: true', async () => {
    signedIn({ isTeacher: true }, 'api-key');
    expect((await call('GET', { allowApiKey: true })).status).toBe(200);
  });

  it.each<[string, AuthResult['via']]>([
    ['a session', 'session'],
    ['a result without via', undefined],
  ])('do not concern %s', async (_label, via) => {
    signedIn({ isTeacher: true }, via);
    expect((await call()).status).toBe(200);
  });
});

// OpenProject #4060: a token or an API key issued before the deactivation.
describe('a deactivated profile', () => {
  const unauthorized = { error: 'Unauthorized' };

  it.each<[string, AuthResult['via'], WithApiAuthOptions]>([
    ['a session', 'session', {}],
    ['an API key', 'api-key', { allowApiKey: true }],
  ])('is refused with 401 and fixed text, with %s', async (_label, via, options) => {
    signedIn({ isAdmin: true, isTeacher: true, isActive: false }, via);
    const response = await call('GET', options);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual(unauthorized);
    expect(handler).not.toHaveBeenCalled();
  });

  it('is refused before the role check: 401, not 403', async () => {
    signedIn({ isStudent: true, isActive: false });
    expect((await call('GET', { requiredRole: 'admin' })).status).toBe(401);
  });

  it('is refused on a write too', async () => {
    signedIn({ isTeacher: true, isActive: false });
    expect((await call('POST')).status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('options before the handler', () => {
  it('work the same as options after it', async () => {
    signedIn({ isTeacher: true }, 'api-key');
    const request = new Request('http://localhost/api/thing', { method: 'POST' });
    const response = await withApiAuth(request, { allowApiKey: true }, handler);
    expect(response.status).toBe(200);
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ profileId: 'profile-1' }),
      request
    );
  });

  it('still need a handler', () => {
    const untyped = withApiAuth as unknown as (request: Request, options: object) => unknown;
    expect(() => untyped(new Request('http://localhost/api/thing'), {})).toThrow(TypeError);
  });
});

describe('anything that throws', () => {
  const internal = { error: 'Internal server error' };

  it.each<[string, () => void]>([
    ['the handler', () => handler.mockRejectedValueOnce(new Error('relation "x" leaked detail'))],
    [
      'the profile lookup',
      () => jest.mocked(loadAuthedProfile).mockRejectedValueOnce(new Error('lookup failed')),
    ],
    [
      'authentication',
      () => jest.mocked(authenticateRequest).mockRejectedValueOnce(new Error('auth down')),
    ],
  ])('in %s becomes a logged 500 without the raw message', async (_label, arrange) => {
    signedIn({ isTeacher: true });
    arrange();

    const response = await call('POST');

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual(internal);
    expect(logger.error).toHaveBeenCalledWith('[withApiAuth] unhandled error', expect.any(Error), {
      method: 'POST',
      path: '/api/thing',
    });
  });

  it("lets Next's redirect() through to the framework", async () => {
    signedIn({ isTeacher: true });
    handler.mockImplementationOnce(async () => redirect('/sign-in'));

    await expect(call()).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_REDIRECT'),
    });
    expect(logger.error).not.toHaveBeenCalled();
  });
});
