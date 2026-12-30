/**
 * @jest-environment node
 *
 * Edge cases of lib/auth/api-auth.ts (the happy paths are in
 * api-auth.test.ts). Every credential is built at run time so no
 * key-shaped literal reaches the repo.
 */
import { hashApiKey } from '@/lib/api-keys';
import { logger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { authenticateRequest } from './api-auth';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const KEY_OWNER = { id: 'auth-key-owner', email: 'key-owner@example.com' };
const COOKIE_USER = { id: 'auth-cookie-user', email: 'cookie-user@example.com' };
const NOW = new Date('2026-12-06T12:00:00.000Z');

const apiKey = () => ['gcrm', 'x'.repeat(43)].join('_');
const sessionToken = () => ['fixture', 'session', String(Date.now())].join('-');

type KeyRow = { user_id: string; is_active: boolean; expires_at: string | null };
type Lookup = { data: KeyRow | null; error: { message: string } | null };
type UserLookup = { data: { user: unknown }; error: { message: string } | null };

const ACTIVE_ROW: KeyRow = { user_id: KEY_OWNER.id, is_active: true, expires_at: null };
const NO_ROW: Lookup = { data: null, error: { message: 'JSON object requested, 0 rows' } };

function settle<T>(value: T | Error): Promise<T> {
  return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
}

function mockAdmin(lookup: Lookup | Error, owner: UserLookup | Error = ownerFound()) {
  const single = jest.fn(() => settle(lookup));
  const eqActive = jest.fn(() => ({ single }));
  const eqHash = jest.fn(() => ({ eq: eqActive }));
  const select = jest.fn(() => ({ eq: eqHash }));
  const updateEq = jest.fn(() => Promise.reject(new Error('last_used_at update failed')));
  const update = jest.fn(() => ({ eq: updateEq }));
  const getUserById = jest.fn(() => settle(owner));
  const client = { from: jest.fn(() => ({ select, update })), auth: { admin: { getUserById } } };
  jest
    .mocked(createAdminClient)
    .mockReturnValue(client as unknown as ReturnType<typeof createAdminClient>);
  return { eqHash, eqActive, update, getUserById };
}

function ownerFound(): UserLookup {
  return { data: { user: KEY_OWNER }, error: null };
}

function mockSession(user: unknown, error: { message: string } | null = null) {
  const getUser = jest.fn(() => Promise.resolve({ data: { user }, error }));
  jest
    .mocked(createClient)
    .mockResolvedValue({ auth: { getUser } } as unknown as Awaited<
      ReturnType<typeof createClient>
    >);
  return { getUser };
}

function request(...authorization: string[]): Request {
  const headers = new Headers();
  authorization.forEach((value) => headers.append('Authorization', value));
  return new Request('http://localhost:3000/api/song', { headers });
}

const userOrNull = (pending: Promise<{ user: unknown }>) =>
  pending.then(
    (result) => result.user,
    () => null
  );

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('authenticateRequest — Authorization header in broken shapes', () => {
  it.each([
    ['two spaces after Bearer', () => `Bearer  ${apiKey()}`],
    ['a lower-case scheme', () => `bearer ${apiKey()}`],
  ])('rejects %s before any lookup', async (_label, header) => {
    const result = await authenticateRequest(request(header()));

    expect(result).toEqual({
      user: null,
      status: 401,
      error: 'Invalid Authorization header format. Use: Bearer <token>',
    });
    expect(createAdminClient).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects two Authorization headers (joined into one value) before any lookup', async () => {
    const result = await authenticateRequest(request(`Bearer ${apiKey()}`, `Bearer ${apiKey()}`));

    expect(result.status).toBe(401);
    expect(result.user).toBeNull();
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('treats a whitespace-only header as no header: only a cookie session can pass', async () => {
    const { getUser } = mockSession(null, { message: 'Auth session missing!' });

    const result = await authenticateRequest(request('   '));

    expect(result.status).toBe(401);
    expect(result.user).toBeNull();
    expect(getUser).toHaveBeenCalledWith();
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});

describe('authenticateRequest — API key shape and state', () => {
  it('looks up a bare prefix like any key and refuses it without trying a session', async () => {
    const { eqHash } = mockAdmin(NO_ROW);

    const result = await authenticateRequest(request('Bearer gcrm_'));

    expect(result).toEqual({ user: null, status: 401, error: 'Invalid API key' });
    expect(eqHash).toHaveBeenCalledWith('key_hash', hashApiKey('gcrm_'));
    expect(createClient).not.toHaveBeenCalled();
  });

  it('does not treat an upper-case prefix as an API key', async () => {
    const token = apiKey().replace('gcrm_', 'GCRM_');
    const { getUser } = mockSession(null, { message: 'invalid JWT' });

    const result = await authenticateRequest(request(`Bearer ${token}`));

    expect(result.status).toBe(401);
    expect(result.error).toBe('Invalid session token');
    expect(getUser).toHaveBeenCalledWith(token);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('asks only for active keys, so a revoked key finds no row', async () => {
    const { eqActive, getUserById } = mockAdmin(NO_ROW);

    const result = await authenticateRequest(request(`Bearer ${apiKey()}`));

    expect(eqActive).toHaveBeenCalledWith('is_active', true);
    expect(result.status).toBe(401);
    expect(getUserById).not.toHaveBeenCalled();
  });

  describe('expiry, one second either side (fake clock)', () => {
    beforeEach(() => jest.useFakeTimers({ now: NOW }));
    afterEach(() => jest.useRealTimers());

    const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs).toISOString();

    it.each([
      ['expired one second ago', at(-1000)],
      ['expiring this exact millisecond', at(0)],
    ])('refuses a key %s without resolving its owner', async (_label, expiresAt) => {
      const { getUserById, update } = mockAdmin({
        data: { ...ACTIVE_ROW, expires_at: expiresAt },
        error: null,
      });

      const result = await authenticateRequest(request(`Bearer ${apiKey()}`));

      expect(result).toEqual({ user: null, status: 401, error: 'API key expired' });
      expect(getUserById).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it.each([
      ['expiring in one second', at(1000)],
      ['with no expiry', null],
    ])('accepts a key %s', async (_label, expiresAt) => {
      mockAdmin({ data: { ...ACTIVE_ROW, expires_at: expiresAt }, error: null });

      const result = await authenticateRequest(request(`Bearer ${apiKey()}`));

      expect(result.status).toBe(200);
      expect(result.user).toMatchObject(KEY_OWNER);
    });
  });

  it('refuses a key whose owner is gone even when the lookup reports no error', async () => {
    mockAdmin({ data: ACTIVE_ROW, error: null }, { data: { user: null }, error: null });

    const result = await authenticateRequest(request(`Bearer ${apiKey()}`));

    expect(result).toEqual({ user: null, status: 404, error: 'User not found' });
  });

  it('accepts a 100 000-character key-shaped header only as a hash lookup', async () => {
    const longKey = ['gcrm', 'x'.repeat(100_000)].join('_');
    const { eqHash } = mockAdmin(NO_ROW);

    const result = await authenticateRequest(request(`Bearer ${longKey}`));

    expect(result.status).toBe(401);
    expect(eqHash).toHaveBeenCalledWith('key_hash', hashApiKey(longKey));
  });
});

describe('authenticateRequest — failing dependencies never yield a user', () => {
  it.each([
    ['the key lookup throws', () => mockAdmin(new Error('fetch failed'))],
    [
      'resolving the key owner throws',
      () => mockAdmin({ data: ACTIVE_ROW, error: null }, new Error('fetch failed')),
    ],
  ])('when %s', async (_label, arrange) => {
    arrange();

    await expect(
      userOrNull(authenticateRequest(request(`Bearer ${apiKey()}`)))
    ).resolves.toBeNull();
  });
});

describe('authenticateRequest — a header and a cookie session at once', () => {
  it('a refused API key is not rescued by a valid cookie session', async () => {
    mockAdmin(NO_ROW);
    mockSession(COOKIE_USER);

    const result = await authenticateRequest(request(`Bearer ${apiKey()}`));

    expect(result.status).toBe(401);
    expect(result.user).toBeNull();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('a valid API key wins over the cookie session of another user', async () => {
    mockAdmin({ data: ACTIVE_ROW, error: null });
    mockSession(COOKIE_USER);

    const result = await authenticateRequest(request(`Bearer ${apiKey()}`));

    expect(result.user).toMatchObject(KEY_OWNER);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('a refused session bearer is checked as itself, never as the cookie session', async () => {
    const token = sessionToken();
    const { getUser } = mockSession(null, { message: 'invalid JWT' });

    const result = await authenticateRequest(request(`Bearer ${token}`));

    expect(result.status).toBe(401);
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(getUser).toHaveBeenCalledWith(token);
  });
});

describe('secrets stay out of logs', () => {
  it('never hands the key or its hash to the logger, even when logging a failure', async () => {
    const key = apiKey();
    mockAdmin({ data: ACTIVE_ROW, error: null });

    await authenticateRequest(request(`Bearer ${key}`));
    await flush();

    const logged = [logger.info, logger.warn, logger.error, logger.debug]
      .flatMap((fn) => jest.mocked(fn).mock.calls.flat())
      .map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : JSON.stringify(arg)))
      .join('\n');
    expect(logger.error).toHaveBeenCalled();
    expect(logged).not.toContain(key);
    expect(logged).not.toContain(hashApiKey(key));
  });
});
