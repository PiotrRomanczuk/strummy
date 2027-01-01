/**
 * @jest-environment node
 *
 * proxy.ts as the gate in front of every page: who gets in, where the others go
 * and in which language. The proxy, the Supabase client and Next's request and
 * response are real; only the network behind the client is scripted, because an
 * auth server that is down or a profile that cannot be read are not states a
 * real stack can be put in on demand. Real sessions: proxy.rls.test.ts.
 * The /dashboard/admin gate is not covered here.
 */
jest.mock('next/server', () => jest.requireActual('next/server'));
// jest.config.integration.ts swaps the client for a stub; this suite needs the real one.
jest.mock('@supabase/supabase-js', () =>
  jest.requireActual('./node_modules/@supabase/supabase-js')
);

import { NextRequest } from 'next/server';

import { postLoginPath } from '@/lib/auth/post-login-redirect';
import { proxy } from './proxy';

const SITE = 'http://localhost:3000';
const HOUR = 3600;
const USER = { id: 'auth-1', aud: 'authenticated', email: 'ola@example.com' };
const STUDENT = { is_active: true, is_student: true, locale: 'pl' };

/** What the scripted network answers per path; a function that throws is a dead connection. */
type Answer = () => Response;
let network: Record<string, Answer>;
let requests: string[];

const json = (status: number, body: unknown): Answer => {
  return () => new Response(JSON.stringify(body), { status });
};
const down: Answer = () => {
  throw new TypeError('fetch failed');
};
const AUTH_USER = '/auth/v1/user';
const PROFILE = '/rest/v1/profiles';
const REFRESH = '/auth/v1/token';
const LOGOUT = '/auth/v1/logout';

const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** A session as the auth server issues it; `expiresIn` seconds from now. */
function session(refreshToken: string, expiresIn: number) {
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  const claims = [
    { alg: 'HS256', typ: 'JWT' },
    { sub: USER.id, exp },
  ].map(base64);
  return {
    access_token: `${claims.join('.')}.signature`,
    refresh_token: refreshToken,
    token_type: 'bearer',
    expires_in: expiresIn,
    expires_at: exp,
    user: USER,
  };
}

const DATABASE = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
const SESSION_COOKIE = `sb-${DATABASE.hostname.split('.')[0]}-auth-token`;
const sessionCookie = (expiresIn = HOUR) =>
  `${SESSION_COOKIE}=base64-${base64(session('refresh-old', expiresIn))}`;

const visit = (path: string, headers: Record<string, string> = {}) =>
  proxy(new NextRequest(new URL(path, SITE), { headers }));
const visitSignedIn = (path: string, otherCookies = '') =>
  visit(path, { cookie: [sessionCookie(), otherCookies].filter(Boolean).join('; ') });

const target = (response: Response) => new URL(response.headers.get('location') ?? 'about:blank');
/** Passed on to the page: no redirect, no body of its own. */
const isLetIn = (response: Response) => response.headers.get('x-middleware-next') === '1';

const realFetch = global.fetch;

beforeEach(() => {
  requests = [];
  network = { [AUTH_USER]: json(200, USER), [PROFILE]: json(200, STUDENT) };
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push(`${init?.method ?? 'GET'} ${url.pathname}`);
    const answer = network[url.pathname];
    if (!answer) throw new Error(`unexpected request to ${url.pathname}`);
    return answer();
  }) as typeof fetch;
  for (const method of ['info', 'log', 'warn', 'error'] as const) {
    jest.spyOn(console, method).mockImplementation(() => undefined);
  }
});

afterAll(() => {
  global.fetch = realFetch;
});

describe('a visitor without a session', () => {
  it.each([
    '/dashboard',
    '/dashboard/lessons/7f0c',
    '/dashboard/songs?q=Dziwny%20jest%20ten%20%C5%9Bwiat&page=2',
    '/dashboard/songs?tag=rock&tag=blues+rock',
    '/dashboard/users/%C5%BBaneta%2FNowak?tab=a%26b%3Dc',
    '/dashboard/lessons?redirect=/dashboard/songs&error=forbidden&demo=true',
  ])('is asked to sign in and comes back to %s', async (path) => {
    const response = await visit(path);

    expect(response.status).toBe(307);
    const signIn = target(response);
    expect(`${signIn.origin}${signIn.pathname}`).toBe(`${SITE}/sign-in`);
    // Nothing of the page's own query leaks into the sign-in page's.
    expect([...signIn.searchParams.keys()]).toEqual(['redirect']);
    // What the sign-in page makes of it (app/(auth)/sign-in/page.tsx).
    expect(postLoginPath(signIn.searchParams.get('redirect'))).toBe(path);
  });

  it.each(['/', '/sign-in', '/onboarding', '/for-teachers'])('opens %s', async (path) => {
    expect(isLetIn(await visit(path))).toBe(true);
  });
});

describe('a session that cannot be confirmed does not open the dashboard', () => {
  it('while the auth server is down, and the session is not thrown away', async () => {
    network[AUTH_USER] = down;

    const response = await visitSignedIn('/dashboard/songs?page=2');

    expect(target(response).searchParams.get('redirect')).toBe('/dashboard/songs?page=2');
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('when the auth server no longer knows it', async () => {
    network[AUTH_USER] = json(403, { code: 'session_not_found', message: 'Session not found' });
    expect(target(await visitSignedIn('/dashboard')).pathname).toBe('/sign-in');
  });

  it('when it has expired and cannot be renewed', async () => {
    network[REFRESH] = json(400, { code: 'refresh_token_not_found', message: 'Not Found' });
    const response = await visit('/dashboard', { cookie: sessionCookie(-HOUR) });
    expect(target(response).pathname).toBe('/sign-in');
  });
});

describe('a signed-in person whose profile cannot be read', () => {
  it.each([
    ['the database fails', json(500, { code: 'XX000', message: 'internal error' })],
    ['a column is missing after a bad deploy', json(400, { code: '42703', message: 'no column' })],
    ['the policy refuses', json(403, { code: '42501', message: 'permission denied' })],
  ])('is refused when %s: nobody can tell if the account is active', async (_case, answer) => {
    network[PROFILE] = answer;

    const response = await visitSignedIn('/dashboard/lessons');

    expect(response.status).toBe(307);
    expect(target(response).pathname).toBe('/sign-in');
    expect(target(response).searchParams.get('error')).toBe('profile_unavailable');
    // The fault is ours: the session stays, so the next try works.
    expect(requests).not.toContain(`POST ${LOGOUT}`);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('is refused when the database does not answer at all', async () => {
    network[PROFILE] = down;
    // The client tries a dead connection again for some seconds before it gives up.
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      const pending = visitSignedIn('/dashboard');
      await jest.advanceTimersByTimeAsync(30_000);
      expect(target(await pending).searchParams.get('error')).toBe('profile_unavailable');
    } finally {
      jest.useRealTimers();
    }
  });

  it('is let in when there is no profile at all: the dashboard sends them to onboarding', async () => {
    network[PROFILE] = json(406, { code: 'PGRST116', message: 'The result contains 0 rows' });

    const response = await visitSignedIn('/dashboard');

    expect(isLetIn(response)).toBe(true);
    expect(response.headers.get('x-user-id')).toBe(USER.id);
    expect(response.headers.get('x-user-roles')).toBeNull();
  });
});

it('a deactivated person is signed out on the way to the sign-in page', async () => {
  network[PROFILE] = json(200, { ...STUDENT, is_active: false });
  network[LOGOUT] = () => new Response(null, { status: 204 });

  const response = await visitSignedIn('/dashboard/lessons');

  expect(target(response).searchParams.get('error')).toBe('account_deactivated');
  expect(requests).toContain(`POST ${LOGOUT}`);
});

it('an expired session is renewed once, for the browser and for the page of the same request', async () => {
  network[REFRESH] = json(200, session('refresh-new', HOUR));

  const response = await visit('/dashboard', { cookie: sessionCookie(-HOUR) });

  expect(isLetIn(response)).toBe(true);
  expect(requests.filter((request) => request.includes(REFRESH))).toHaveLength(1);
  // `x-middleware-set-cookie` is how Next hands the new cookie to the page it renders now.
  for (const header of ['set-cookie', 'x-middleware-set-cookie']) {
    const [, stored = ''] =
      new RegExp(`${SESSION_COOKIE}=base64-([\\w-]+)`).exec(response.headers.get(header) ?? '') ??
      [];
    expect(JSON.parse(Buffer.from(stored, 'base64url').toString('utf8')).refresh_token).toBe(
      'refresh-new'
    );
  }
});

describe('the language of the page', () => {
  /** The language the response stores, or null when it leaves the cookie alone. */
  const storedLanguage = (response: Response) =>
    /NEXT_LOCALE=(\w+)/.exec(response.headers.get('set-cookie') ?? '')?.[1] ?? null;
  const chosen = (locale: string) => ({ cookie: `NEXT_LOCALE=${locale}` });
  const POLISH_BROWSER = { 'accept-language': 'pl-PL,pl;q=0.9,en;q=0.8' };

  it.each([
    ['English when nothing is known', '/', {}, 'en'],
    ['the language of the browser', '/sign-in', POLISH_BROWSER, 'pl'],
    ['a chosen language over the browser', '/', { ...POLISH_BROWSER, ...chosen('en') }, null],
    ['the browser over a broken cookie', '/', { ...POLISH_BROWSER, ...chosen('de') }, 'pl'],
    ['?lang= over the chosen one', '/fretboard?lang=pl', chosen('en'), 'pl'],
    ['no unknown ?lang=', '/fretboard?lang=de', chosen('pl'), null],
  ])('a visitor gets %s', async (_case, path, headers, expected) => {
    expect(storedLanguage(await visit(path, headers as Record<string, string>))).toBe(expected);
  });

  it.each([
    ['the saved language over the cookie', '/dashboard', 'pl', 'en', 'pl'],
    ['no new cookie when they agree', '/dashboard', 'pl', 'pl', null],
    ['?lang= over the saved one, for this link', '/dashboard?lang=en', 'pl', 'pl', 'en'],
    ['the cookie over an unknown saved value', '/dashboard', 'de', 'pl', null],
  ])('the dashboard uses %s', async (_case, path, saved, cookie, expected) => {
    network[PROFILE] = json(200, { ...STUDENT, locale: saved });
    const response = await visitSignedIn(path, chosen(cookie).cookie);
    expect(storedLanguage(response)).toBe(expected);
  });

  it('is kept for a year on the whole site', async () => {
    const stored = (await visit('/', POLISH_BROWSER)).headers.get('set-cookie');
    expect(stored).toMatch(/NEXT_LOCALE=pl; Path=\/; .*Max-Age=31536000; SameSite=lax/i);
  });
});

describe('security headers', () => {
  const policy = (response: Response) => response.headers.get('content-security-policy') ?? '';

  it.each(['/', '/sign-in'])('on %s refuse framing and allow our database', async (path) => {
    const response = await visit(path);
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    const connect = policy(response)
      .split('; ')
      .find((directive) => directive.startsWith('connect-src'));
    expect(connect).toContain(DATABASE.origin);
  });

  it('upgrade requests only where the site is served over https', async () => {
    const UPGRADE = 'upgrade-insecure-requests';
    expect(policy(await visit('/'))).not.toContain(UPGRADE);
    expect(policy(await visit('/', { 'x-forwarded-proto': 'https' }))).toContain(UPGRADE);
  });
});

it('an auth code that landed on the home page is handed to the callback, alone', async () => {
  const code = '5b1f0c7e-2d34-4c8a-9a51-0e6f3b7d1a22';
  const response = await visit(`/?code=${code}&next=https://evil.example`);
  expect(target(response).href).toBe(`${SITE}/auth/callback?code=${code}`);
  expect(isLetIn(await visit('/?code=PROMO10'))).toBe(true);
});
