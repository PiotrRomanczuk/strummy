/**
 * @jest-environment node
 */
jest.mock('next/server', () => jest.requireActual('next/server'));

import { NextRequest, NextResponse } from 'next/server';
import { openProxySession } from './session-proxy';

const getUser = jest.fn();
const signOut = jest.fn();
let cookieAdapter: {
  getAll: () => { name: string; value: string }[];
  setAll: (cookies: { name: string; value: string; options?: object }[]) => void;
};

jest.mock('@supabase/ssr', () => ({
  createServerClient: jest.fn((_url: string, _key: string, options: { cookies: never }) => {
    cookieAdapter = options.cookies;
    return { auth: { getUser, signOut } };
  }),
}));

const CONFIG = { url: 'http://stack.test', anonKey: 'anon' };

function open() {
  const request = new NextRequest('http://app.test/dashboard', {
    headers: { cookie: 'sb-test-auth-token=old' },
  });
  const response = NextResponse.next();
  return { request, response, session: openProxySession(request, response, CONFIG) };
}

beforeEach(() => {
  getUser.mockReset();
  signOut.mockReset();
});

describe('openProxySession', () => {
  it('reads cookies from the request', () => {
    open();
    expect(cookieAdapter.getAll()).toEqual([{ name: 'sb-test-auth-token', value: 'old' }]);
  });

  it('writes a refreshed cookie to the request and to the response', () => {
    const { request, response } = open();
    cookieAdapter.setAll([{ name: 'sb-test-auth-token', value: 'new', options: { path: '/' } }]);
    expect(request.cookies.get('sb-test-auth-token')?.value).toBe('new');
    expect(response.cookies.get('sb-test-auth-token')?.value).toBe('new');
  });

  it('returns the signed-in person in the application shape', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'account-1' } }, error: null });
    await expect(open().session.getUser()).resolves.toEqual({
      user: {
        id: 'account-1',
        email: undefined,
        emailVerified: false,
        metadata: {},
        identities: [],
      },
      error: undefined,
    });
  });

  it('answers no user plus the reason, and does not throw, without a session', async () => {
    getUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'Auth session missing!' },
    });
    await expect(open().session.getUser()).resolves.toEqual({
      user: null,
      error: 'Auth session missing!',
    });
  });

  it('signs the request session out', async () => {
    signOut.mockResolvedValue({ error: null });
    await open().session.signOut();
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
