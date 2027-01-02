/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { POST } from './route';
import { secretsMatch } from '@/lib/auth/secret-compare';
import { fetchAndSyncRecentEvents } from '@/lib/services/google-calendar-sync';
import { createAdminClient } from '@/lib/supabase/admin';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/services/google-calendar-sync', () => ({ fetchAndSyncRecentEvents: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('@/lib/auth/secret-compare', () => ({
  secretsMatch: jest.fn(jest.requireActual('@/lib/auth/secret-compare').secretsMatch),
}));

const SECRET = 'calendar-channel-token';

function notification(token?: string, state: string | null = 'sync'): NextRequest {
  const headers = new Headers({
    'x-goog-channel-id': 'channel-1',
    'x-goog-resource-id': 'resource-1',
  });
  if (state !== null) headers.set('x-goog-resource-state', state);
  if (token !== undefined) headers.set('x-goog-channel-token', token);
  return new NextRequest('http://localhost/api/webhooks/google-calendar', {
    method: 'POST',
    headers,
  });
}

describe('POST /api/webhooks/google-calendar — headers, channel token and resource state', () => {
  const env = { ...process.env };

  beforeEach(() => {
    process.env = { ...env, GOOGLE_CALENDAR_WEBHOOK_SECRET: SECRET };
    jest.clearAllMocks();
  });

  afterAll(() => {
    process.env = env;
  });

  it('accepts the configured token, compared in constant time', async () => {
    const res = await POST(notification(SECRET));

    expect(res.status).toBe(200);
    expect(secretsMatch).toHaveBeenCalledWith(SECRET, SECRET);
  });

  it.each([
    ['missing token', undefined],
    ['wrong token of the same length', 'calendar-channel-tokeN'],
    ['token with a suffix', `${SECRET}-extra`],
  ])('returns 401 for a %s', async (_label, token) => {
    const res = await POST(notification(token));
    expect(res.status).toBe(401);
  });

  it.each([
    ['in production', { VERCEL_ENV: 'production', NODE_ENV: 'production' }],
    ['in development', { NODE_ENV: 'development' }],
  ])('returns 401 without a configured secret %s, even with the old skip flag', async (_l, env) => {
    delete process.env.GOOGLE_CALENDAR_WEBHOOK_SECRET;
    Object.assign(process.env, env, { CALENDAR_WEBHOOK_SKIP_TOKEN: 'true' });

    expect((await POST(notification(SECRET))).status).toBe(401);
    expect((await POST(notification())).status).toBe(401);
  });

  it.each(['x-goog-channel-id', 'x-goog-resource-id'])(
    'returns 400 without %s, even with the right token',
    async (header) => {
      const req = notification(SECRET, 'exists');
      req.headers.delete(header);

      const res = await POST(req);

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'Missing headers' });
      expect(createAdminClient).not.toHaveBeenCalled();
    }
  );

  it.each(['unknown_state', 'watch', null])(
    'ignores the resource state %p with 200, without reading the database or syncing',
    async (state) => {
      const res = await POST(notification(SECRET, state));

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ status: 'ignored' });
      expect(createAdminClient).not.toHaveBeenCalled();
      expect(fetchAndSyncRecentEvents).not.toHaveBeenCalled();
    }
  );
});
