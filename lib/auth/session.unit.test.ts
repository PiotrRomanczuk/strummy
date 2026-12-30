/**
 * @jest-environment node
 *
 * The seam's own mapping, with the auth server's answers scripted: an error
 * with a user in the reply, and a failed sign-out, are not states the real
 * stack can be put in on demand. Real sessions: session.rls.test.ts.
 */
const getUser = jest.fn();
const signOut = jest.fn();

jest.mock('server-only', () => ({}));
jest.mock('next/headers', () => ({
  cookies: jest.fn(async () => ({ get: () => undefined, getAll: () => [], set: jest.fn() })),
}));
jest.mock('@supabase/ssr', () => ({
  createServerClient: jest.fn(() => ({ auth: { getUser, signOut } })),
}));

import { getBearerUser, getSessionUser, signOutServer } from './session';

const ACCOUNT = { id: 'account-1', email: 'anna@example.test' };

beforeEach(() => {
  getUser.mockReset();
  signOut.mockReset();
});

describe('getSessionUser', () => {
  it('asks about the cookie session and returns the application shape', async () => {
    getUser.mockResolvedValue({ data: { user: ACCOUNT }, error: null });
    await expect(getSessionUser()).resolves.toEqual({
      id: 'account-1',
      email: 'anna@example.test',
      emailVerified: false,
      metadata: {},
      identities: [],
    });
    expect(getUser).toHaveBeenCalledWith();
  });

  it('answers null when the auth server reports an error, even with a user in the reply', async () => {
    getUser.mockResolvedValue({ data: { user: ACCOUNT }, error: { message: 'expired' } });
    await expect(getSessionUser()).resolves.toBeNull();
  });
});

describe('getBearerUser', () => {
  it('checks the given token, not the cookie', async () => {
    getUser.mockResolvedValue({ data: { user: ACCOUNT }, error: null });
    await expect(getBearerUser('token-abc')).resolves.toMatchObject({ id: 'account-1' });
    expect(getUser).toHaveBeenCalledWith('token-abc');
  });

  it('answers null for a refused token', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'bad jwt' } });
    await expect(getBearerUser('token-abc')).resolves.toBeNull();
  });
});

describe('signOutServer', () => {
  it('ends this browser session only', async () => {
    signOut.mockResolvedValue({ error: null });
    await expect(signOutServer()).resolves.toEqual({ error: null });
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('hands back why it failed, with the status and code the log needs', async () => {
    signOut.mockResolvedValue({
      error: { message: 'upstream down', status: 502, code: 'unexpected_failure' },
    });
    await expect(signOutServer()).resolves.toEqual({
      error: { message: 'upstream down', status: 502, code: 'unexpected_failure' },
    });
  });
});
