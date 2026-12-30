/**
 * The browser seam's mapping, with the auth server's answers scripted. Real
 * sessions in a real browser: tests/flows/f01-account, f02-student-invite.
 */
const auth = {
  getUser: jest.fn(),
  setSession: jest.fn(),
  updateUser: jest.fn(),
  signOut: jest.fn(),
};

// jest.setup.js stubs the app's client for everyone; here the real one runs.
jest.unmock('@/lib/supabase/client');
jest.mock('@supabase/ssr', () => ({ createBrowserClient: jest.fn(() => ({ auth })) }));

import { adoptLinkSession, getBrowserUser, setPassword, signOutHere } from './browser-session';

const REFUSED = { error: { message: 'refused' } };

beforeEach(() => Object.values(auth).forEach((call) => call.mockReset()));

describe('getBrowserUser', () => {
  it("returns the application's own shape", async () => {
    auth.getUser.mockResolvedValue({
      data: {
        user: { id: 'a1', email: 'anna@example.test', user_metadata: { full_name: 'Anna' } },
      },
    });
    await expect(getBrowserUser()).resolves.toEqual({
      id: 'a1',
      email: 'anna@example.test',
      emailVerified: false,
      metadata: { full_name: 'Anna' },
      identities: [],
    });
  });

  it('is null for nobody or a refusal, and rejects on an unexpected error', async () => {
    auth.getUser.mockResolvedValueOnce({ data: { user: null }, ...REFUSED });
    await expect(getBrowserUser()).resolves.toBeNull();
    auth.getUser.mockRejectedValueOnce(new Error('unexpected'));
    await expect(getBrowserUser()).rejects.toThrow('unexpected');
  });
});

describe('adoptLinkSession', () => {
  it('signs in with both tokens and hands back the reason of a refusal', async () => {
    auth.setSession.mockResolvedValueOnce({ error: null });
    const tokens = { accessToken: 'acc', refreshToken: 'ref' };
    await expect(adoptLinkSession(tokens)).resolves.toEqual({ error: null });
    expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'acc', refresh_token: 'ref' });
    auth.setSession.mockResolvedValueOnce(REFUSED);
    await expect(adoptLinkSession(tokens)).resolves.toEqual({ error: 'refused' });
  });
});

describe('setPassword', () => {
  it('clears "password pending" together with the new password', async () => {
    auth.updateUser.mockResolvedValueOnce({ error: null });
    await expect(setPassword('abc12345')).resolves.toEqual({ error: null });
    expect(auth.updateUser).toHaveBeenCalledWith({
      password: 'abc12345',
      data: { password_pending: false },
    });
    auth.updateUser.mockResolvedValueOnce(REFUSED);
    await expect(setPassword('abc12345')).resolves.toEqual({ error: 'refused' });
    auth.updateUser.mockResolvedValueOnce({ error: { message: '' } });
    await expect(setPassword('abc12345')).resolves.toEqual({ error: 'unknown' });
  });
});

describe('signOutHere', () => {
  it('ends the session of this browser only', async () => {
    auth.signOut.mockResolvedValue({ error: null });
    await signOutHere();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});
