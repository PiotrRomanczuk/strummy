/**
 * @jest-environment node
 *
 * GET /auth/signout without a session: the SSR client runs against an empty
 * cookie store (no `@/lib/supabase` mock). Whether signOut succeeds, fails or
 * throws, the route logs it and still ends on /sign-in.
 */
const mockCookieStore = { get: () => undefined, getAll: () => [], set: jest.fn() };

jest.mock('next/headers', () => ({
  cookies: jest.fn(async () => mockCookieStore),
}));

jest.mock('next/server', () => ({
  NextResponse: {
    redirect: (url: URL, init?: { status?: number }) => ({
      status: init?.status ?? 307,
      headers: new Map([['location', String(url)]]),
    }),
  },
}));

import { GET } from './route';

describe('GET /auth/signout', () => {
  it('redirects to /sign-in with 303 even when there is no session to end', async () => {
    const response = (await GET(new Request('http://localhost:3000/auth/signout'))) as unknown as {
      status: number;
      headers: Map<string, string>;
    };

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('http://localhost:3000/sign-in');
  });
});
