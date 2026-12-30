/**
 * @jest-environment node
 *
 * What the two gates write. Both run for real, down to the logger; only the
 * session lookups are mocked. Each test uses its own path or action, because
 * the refusal throttle remembers them for the life of the module.
 */
import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { authenticateRequest, type AuthResult } from '@/lib/auth/api-auth';
import { loadAuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { logger } from '@/lib/logger';
import { authorizeAction, runAction } from './action-auth';
import { REFUSAL_WINDOW_MS } from './refusal-throttle';
import { withApiAuth, type WithApiAuthOptions } from './withApiAuth';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }),
}));

const { redirect } = jest.requireActual<typeof import('next/navigation')>('next/navigation');
const USER = { id: 'auth-1', email: 'someone@example.com' } as User;
let warn: jest.SpyInstance;
let info: jest.SpyInstance;

type Who = { isActive?: boolean; isDevelopment?: boolean };

function route(who: Who | null = {}, via: AuthResult['via'] = 'session') {
  const { isActive = true, isDevelopment = false } = who ?? {};
  jest.mocked(authenticateRequest).mockResolvedValue({ user: USER, status: 200, via });
  jest.mocked(loadAuthedProfile).mockResolvedValue(
    who && {
      user: USER,
      profileId: 'profile-1',
      roles: { isAdmin: false, isTeacher: true, isStudent: false },
      flags: { isParent: false, isDevelopment },
      isActive,
    }
  );
}

const call = (path: string, options: WithApiAuthOptions = {}, method = 'GET') =>
  withApiAuth(
    new Request(`http://localhost${path}`, {
      method,
      headers: { 'x-request-id': 'req-1', 'x-forwarded-for': '203.0.113.7' },
    }),
    options,
    async () => NextResponse.json({ ok: true }, { status: 201 })
  );

function action(session: object = {}) {
  const teacher = { user: USER, profileId: 'profile-1', isTeacher: true, isDevelopment: false };
  jest
    .mocked(getUserWithRolesSSR)
    .mockResolvedValue({ ...teacher, ...session } as Awaited<
      ReturnType<typeof getUserWithRolesSSR>
    >);
}

const crash = () => {
  throw new Error('boom');
};

beforeEach(() => {
  // Here, not at the top: the Jest config restores spies before every test.
  warn = jest.spyOn(logger, 'warn').mockImplementation(() => {});
  info = jest.spyOn(logger, 'info').mockImplementation(() => {});
  jest.spyOn(logger, 'error').mockImplementation(() => {});
});

describe('withApiAuth refusals', () => {
  it.each<[string, () => void, WithApiAuthOptions, number, object]>([
    ['api-key-not-accepted', () => route({}, 'api-key'), {}, 403, { via: 'api-key' }],
    ['no-profile', () => route(null), {}, 403, { ip: '203.0.113.7' }],
    ['inactive', () => route({ isActive: false }), {}, 401, { profileId: 'profile-1' }],
    ['role', () => route(), { requiredRole: 'admin' }, 403, { profileId: 'profile-1' }],
    ['demo-write', () => route({ isDevelopment: true }), { blockDemo: true }, 403, {}],
  ])('%s leaves one warn line', async (reason, setup, options, status, extra) => {
    setup();
    await call(`/api/refuse-${reason}?name=Anna`, options);
    const path = `/api/refuse-${reason}`;
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'Access refused',
      expect.objectContaining({ reason, status, method: 'GET', path, requestId: 'req-1', ...extra })
    );
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/Anna|example\.com/);
  });

  it('names a visitor by address, and counts a scan over ids as one', async () => {
    const refused = { user: null, status: 401, error: 'Unauthorized' };
    jest.mocked(authenticateRequest).mockResolvedValue(refused);
    await call('/api/scan/7f0c0f0e-1111-4222-8333-444455556666');
    await call('/api/scan/7f0c0f0e-1111-4222-8333-444455557777');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][1]).toMatchObject({ reason: 'unauthenticated', ip: '203.0.113.7' });
  });

  it('writes again after the window, with the number left out', async () => {
    const start = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
    route();
    for (let i = 0; i < 3; i += 1) await call('/api/window', { requiredRole: 'admin' });
    expect(warn).toHaveBeenCalledTimes(1);

    clock.mockReturnValue(start + REFUSAL_WINDOW_MS);
    await call('/api/window', { requiredRole: 'admin' });
    clock.mockRestore();
    // Counts of other clients may follow as 'Access refused, repeats'.
    expect(warn).toHaveBeenCalledWith(
      'Access refused',
      expect.objectContaining({ path: '/api/window', repeatedBefore: 2 })
    );
  });
});

describe('withApiAuth request line', () => {
  it('writes one info line per call: who, what, result, time', async () => {
    route();
    await call('/api/served?student=Anna', {}, 'POST');
    const what = { method: 'POST', path: '/api/served', status: 201 };
    const who = { userId: 'auth-1', profileId: 'profile-1', role: 'teacher', via: 'session' };
    expect(warn).not.toHaveBeenCalled();
    expect(info.mock.calls).toEqual([
      ['API request', { ...what, ...who, durationMs: expect.any(Number) }],
    ]);
  });

  it.each<[string, () => never, unknown]>([
    ['a crash as 500', crash, 500],
    ['a redirect', () => redirect('/login'), 'redirect'],
  ])('records %s', async (_label, handler, status) => {
    route();
    const request = new Request('http://localhost/api/ends');
    await withApiAuth(request, async () => handler()).catch(() => {});
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith('API request', expect.objectContaining({ status }));
  });

  it('answers the request even when the logger fails', async () => {
    route();
    info.mockImplementationOnce(crash);
    expect((await call('/api/log-down')).status).toBe(201);
  });
});

describe('server actions', () => {
  it.each([
    ['unauthenticated', { user: null, profileId: '' }, 401, { ip: '203.0.113.9' }],
    ['no-profile', { profileId: '' }, 401, { ip: '203.0.113.9' }],
    ['role', {}, 403, { profileId: 'profile-1' }],
    ['demo-write', { isDevelopment: true }, 403, { profileId: 'profile-1' }],
  ])('%s leaves one warn line with the action name', async (reason, session, status, extra) => {
    action(session);
    const name = `action-${reason}`;
    await authorizeAction({ name, roles: ['admin'], write: true });
    await authorizeAction({ name, roles: ['admin'], write: true });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('Access refused', { action: name, reason, status, ...extra });
  });

  it('keeps quiet about a visitor where visitors are expected', async () => {
    action({ user: null, profileId: '' });
    await authorizeAction({ name: 'visitors', allowsVisitors: true });
    expect(warn).not.toHaveBeenCalled();
  });

  it.each<[string, () => Promise<unknown>, string]>([
    ['a result', async () => ({ saved: true }), 'ok'],
    ['nothing', async () => undefined, 'ok'],
    ['{ error }', async () => ({ error: 'taken' }), 'error'],
    ['{ success: false }', async () => ({ success: false }), 'error'],
    ['a throw', async () => crash(), 'error'],
    ['redirect()', async () => redirect('/login'), 'redirect'],
  ])('writes one info line for an action ending in %s', async (_label, body, outcome) => {
    action();
    await runAction({ name: 'save' }, body).catch(() => {});
    expect(info.mock.calls).toEqual([
      ['Server action', { action: 'save', outcome, durationMs: expect.any(Number) }],
    ]);
  });

  it('writes a denied line for a refused action', async () => {
    action();
    await runAction({ name: 'admin-only', roles: ['admin'] }, async () => ({}));
    expect(info).toHaveBeenCalledWith(
      'Server action',
      expect.objectContaining({ outcome: 'denied' })
    );
  });
});
