/**
 * Links the unsubscribe route refuses before it looks at the database. What a
 * valid link does, and a forged one: route.rls.test.ts.
 */
import { NextRequest } from 'next/server';

import { generateUnsubscribeToken } from '@/lib/notifications/unsubscribe-token';

import { GET, POST } from './route';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const TYPE = 'lesson_reminder_24h';
const DAY = 24 * 60 * 60 * 1000;

const tokenOfAge = (days: number) => {
  jest.useFakeTimers({ now: Date.now() - days * DAY });
  const token = generateUnsubscribeToken(USER_ID, TYPE);
  jest.useRealTimers();
  return token;
};

describe.each([
  ['GET', GET],
  ['POST', POST],
] as const)('%s /api/notifications/unsubscribe', (method, handler) => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    process.env = { ...OLD_ENV, UNSUBSCRIBE_TOKEN_SECRET: 'unit-unsubscribe-secret' };
  });

  afterEach(() => {
    process.env = OLD_ENV;
  });

  // The person who opened the link reads this text, so it has to name the reason.
  it.each([
    ['without a token', () => ({}), 400, 'missing_token', 'required'],
    [
      // Links in mails from before the token existed.
      'with the old unsigned params',
      () => ({ userId: USER_ID, type: TYPE }),
      400,
      'legacy_params',
      'outdated',
    ],
    [
      'with a token that is not ours',
      () => ({ token: 'a~b~c~d' }),
      401,
      'invalid_token',
      'invalid',
    ],
    ['with an expired token', () => ({ token: tokenOfAge(731) }), 401, 'invalid_token', 'expired'],
  ])('refuses a link %s and says why', async (_what, params, status, error, word) => {
    const query = new URLSearchParams(params() as Record<string, string>);
    const url = `http://localhost:3000/api/notifications/unsubscribe?${query}`;

    const response = await handler(new NextRequest(url, { method }));

    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({
      error,
      message: expect.stringContaining(word),
    });
  });
});
