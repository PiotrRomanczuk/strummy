/**
 * Tests for the HMAC-signed unsubscribe endpoint and token utility.
 *
 * Covers:
 * - Opening the link (GET) → the confirmation page, nothing changed
 * - Confirming (POST) → that type switched off, redirect to the success page
 * - Tampered token → 401
 * - Expired token (over two years) → 401
 * - Missing token → 400
 * - Legacy userId+type params (no token) → 400 with migration message
 */

import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/notifications/unsubscribe/route';
import {
  generateUnsubscribeToken,
  verifyUnsubscribeToken,
} from '@/lib/notifications/unsubscribe-token';

const TEST_SECRET = 'test-secret-for-unsubscribe-hmac';
const MOCK_USER_ID = 'user-00000000-0000-0000-0000-000000000001';
const MOCK_TYPE = 'lesson_reminder_24h';

// Patch NextResponse.redirect and request.formData onto the global mock (jest.setup.js
// includes neither). The one-click body is tested on the real thing in route.rls.test.ts.
beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { NextRequest: MockRequest, NextResponse } = require('next/server');
  MockRequest.prototype.formData ??= async () => new FormData();
  if (!NextResponse.redirect) {
    NextResponse.redirect = (url: URL | string, status = 307) => {
      const location = url instanceof URL ? url.toString() : url;
      return {
        status,
        headers: new Headers({ location }),
      };
    };
  }
});

// What is written is checked here; that it works without a session is checked on
// the real database (app/api/notifications/unsubscribe/route.rls.test.ts).
const mockUpsert = jest.fn();
jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { id: MOCK_USER_ID }, error: null }),
        }),
      }),
      upsert: (...args: unknown[]) => {
        mockUpsert(...args);
        return Promise.resolve({ error: null });
      },
    }),
  }),
}));

describe('Unsubscribe token utility', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    process.env = { ...OLD_ENV, UNSUBSCRIBE_TOKEN_SECRET: TEST_SECRET };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('generates a token that round-trips through verify', () => {
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(20);

    const result = verifyUnsubscribeToken(token);
    expect(result).toEqual({ userId: MOCK_USER_ID, type: MOCK_TYPE });
  });

  it('rejects a token with a tampered payload', () => {
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    const parts = token.split('~');
    parts[1] = parts[1].slice(0, -1) + 'X';
    const tampered = parts.join('~');
    expect(verifyUnsubscribeToken(tampered)).toBeNull();
  });

  it('rejects a token with a tampered HMAC', () => {
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    const parts = token.split('~');
    // Change a character in the MIDDLE of the encoded HMAC (not the last char,
    // which may be a base64 padding byte that doesn't affect decoded value)
    const mid = Math.floor(parts[0].length / 2);
    const original = parts[0][mid];
    const replacement = original === 'A' ? 'B' : 'A';
    parts[0] = parts[0].slice(0, mid) + replacement + parts[0].slice(mid + 1);
    const tampered = parts.join('~');
    expect(verifyUnsubscribeToken(tampered)).toBeNull();
  });

  const tokenOfAge = (days: number) => {
    jest.spyOn(Date, 'now').mockReturnValueOnce(Date.now() - days * 24 * 60 * 60 * 1000);
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    jest.spyOn(Date, 'now').mockRestore();
    return token;
  };

  it('still accepts the link of a mail that has been in the inbox for a year', () => {
    expect(verifyUnsubscribeToken(tokenOfAge(365))).toEqual({
      userId: MOCK_USER_ID,
      type: MOCK_TYPE,
    });
  });

  it('rejects a token older than two years', () => {
    expect(verifyUnsubscribeToken(tokenOfAge(731))).toBeNull();
  });

  it('rejects tokens when secret is missing', () => {
    process.env.UNSUBSCRIBE_TOKEN_SECRET = '';
    expect(verifyUnsubscribeToken('anything')).toBeNull();
  });

  it('throws on generate when secret is missing', () => {
    process.env.UNSUBSCRIBE_TOKEN_SECRET = '';
    expect(() => generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE)).toThrow();
  });

  it('rejects tokens with wrong number of parts', () => {
    expect(verifyUnsubscribeToken('onlyone')).toBeNull();
    expect(verifyUnsubscribeToken('a~b~c')).toBeNull();
    expect(verifyUnsubscribeToken('a~b~c~d~e')).toBeNull();
  });
});

describe('/api/notifications/unsubscribe', () => {
  const OLD_ENV = process.env;
  const BASE_URL = 'http://localhost:3000';

  beforeEach(() => {
    mockUpsert.mockClear();
    process.env = { ...OLD_ENV, UNSUBSCRIBE_TOKEN_SECRET: TEST_SECRET };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('GET only leads to the confirmation page: a mail scanner opening the link changes nothing', async () => {
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    const request = new NextRequest(
      `${BASE_URL}/api/notifications/unsubscribe?token=${encodeURIComponent(token)}`
    );

    const response = await GET(request);

    expect(response.status).toBe(307);
    const page = new URL(response.headers.get('location') ?? '');
    expect(page.pathname).toBe('/unsubscribe');
    expect(Object.fromEntries(page.searchParams)).toEqual({ token });
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('POST switches off exactly the type in the token and redirects to the success page', async () => {
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    const request = new NextRequest(
      `${BASE_URL}/api/notifications/unsubscribe?token=${encodeURIComponent(token)}`,
      { method: 'POST' }
    );

    const response = await POST(request);

    // 303, so the browser fetches the result page instead of posting to it.
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(
      `${BASE_URL}/unsubscribe?success=true&type=${MOCK_TYPE}`
    );
    expect(mockUpsert.mock.calls).toEqual([
      [
        { profile_id: MOCK_USER_ID, notification_type: MOCK_TYPE, enabled: false },
        { onConflict: 'profile_id,notification_type' },
      ],
    ]);
  });

  it.each([
    ['pl', { lang: 'pl' }],
    ['xx', {}],
  ])('takes the language of the mail along when the app has it (%s)', async (lang, passedOn) => {
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    const url = `${BASE_URL}/api/notifications/unsubscribe?token=${encodeURIComponent(token)}&lang=${lang}`;

    const asked = await GET(new NextRequest(url));
    const done = await POST(new NextRequest(url, { method: 'POST' }));

    const params = (response: { headers: Headers }) =>
      Object.fromEntries(new URL(response.headers.get('location') ?? '').searchParams);
    expect(params(asked)).toEqual({ token, ...passedOn });
    expect(params(done)).toEqual({ success: 'true', type: MOCK_TYPE, ...passedOn });
  });

  const handlers = [
    ['GET', GET],
    ['POST', POST],
  ] as const;

  it.each(handlers)('%s returns 401 for a tampered token', async (method, handler) => {
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    const parts = token.split('~');
    parts[1] = parts[1].slice(0, -1) + 'Z';
    const tampered = parts.join('~');

    const request = new NextRequest(
      `${BASE_URL}/api/notifications/unsubscribe?token=${encodeURIComponent(tampered)}`,
      { method }
    );
    const response = await handler(request);

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBe('invalid_token');
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it.each(handlers)('%s returns 401 for an expired token', async (method, handler) => {
    const overTwoYearsAgo = Date.now() - 731 * 24 * 60 * 60 * 1000;
    jest.spyOn(Date, 'now').mockReturnValueOnce(overTwoYearsAgo);
    const token = generateUnsubscribeToken(MOCK_USER_ID, MOCK_TYPE);
    jest.spyOn(Date, 'now').mockRestore();

    const request = new NextRequest(
      `${BASE_URL}/api/notifications/unsubscribe?token=${encodeURIComponent(token)}`,
      { method }
    );
    const response = await handler(request);

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBe('invalid_token');
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it.each(handlers)('%s returns 400 when token is missing entirely', async (method, handler) => {
    const request = new NextRequest(`${BASE_URL}/api/notifications/unsubscribe`, { method });
    const response = await handler(request);

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('missing_token');
  });

  it('returns 400 with migration message for legacy userId+type params', async () => {
    const request = new NextRequest(
      `${BASE_URL}/api/notifications/unsubscribe?userId=${MOCK_USER_ID}&type=${MOCK_TYPE}`
    );
    const response = await GET(request);

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe('legacy_params');
    expect(body.message).toContain('outdated');
  });
});
