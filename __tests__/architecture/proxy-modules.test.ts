/**
 * proxy.ts and the module registry: a switched-off module answers 404, before
 * the request reaches a page or a route handler.
 */
import type { NextRequest } from 'next/server';
import { proxy } from '@/proxy';

jest.mock('next/server', () => {
  const make = (kind: string, status = 200) => ({ kind, status, headers: new Map() });
  return {
    NextResponse: {
      next: () => make('next'),
      rewrite: (url: URL) => ({ ...make('rewrite'), pathname: url.pathname }),
      json: (_body: unknown, init?: { status?: number }) => make('json', init?.status),
    },
  };
});

// A request that reaches the session part of the proxy reads its cookies.
const readCookies = jest.fn(() => []);
const request = (pathname: string) =>
  ({
    method: 'GET',
    url: `http://localhost:3000${pathname}`,
    nextUrl: { pathname, search: '', protocol: 'http:' },
    headers: new Map(),
    cookies: { getAll: readCookies },
  }) as unknown as NextRequest;

const env = process.env as Record<string, string | undefined>;
const original = { ...process.env };

beforeEach(() => {
  // Without a Supabase address the proxy stops after the module check.
  for (const name of Object.keys(env)) if (/SUPABASE/.test(name)) delete env[name];
  env.NEXT_PUBLIC_ENABLED_MODULES = 'users';
  readCookies.mockClear();
});

afterAll(() => {
  process.env = original;
});

describe('proxy with a module selection', () => {
  it('sends a page of a switched-off module to the 404 page', async () => {
    const response = await proxy(request('/dashboard/songs/1'));
    expect(response).toMatchObject({ kind: 'rewrite', pathname: '/module-disabled' });
    expect(response.headers.get('X-Frame-Options')).toBe('DENY');
  });

  it('answers 404 for an API route of a switched-off module', async () => {
    expect(await proxy(request('/api/song'))).toMatchObject({ kind: 'json', status: 404 });
  });

  it.each(['/dashboard/users', '/dashboard', '/sign-in'])('lets %s through', async (path) => {
    expect(await proxy(request(path))).toMatchObject({ kind: 'next' });
  });

  it('passes an enabled API route on without a session lookup', async () => {
    expect(await proxy(request('/api/users'))).toMatchObject({ kind: 'next' });
    expect(readCookies).not.toHaveBeenCalled();
  });

  it('blocks nothing when no selection is set', async () => {
    delete env.NEXT_PUBLIC_ENABLED_MODULES;
    expect(await proxy(request('/api/song'))).toMatchObject({ kind: 'next' });
    expect(await proxy(request('/dashboard/songs'))).toMatchObject({ kind: 'next' });
  });
});
