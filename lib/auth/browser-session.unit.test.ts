/**
 * The browser seam's mapping, with the auth server's answers scripted. Real
 * sessions in a real browser: tests/flows/f01-account, f02-student-invite.
 */
const auth = {
  getUser: jest.fn(),
  getSession: jest.fn(),
  setSession: jest.fn(),
  updateUser: jest.fn(),
  signOut: jest.fn(),
};

// jest.setup.js stubs the app's client for everyone; here the real one runs.
jest.unmock('@/lib/supabase/client');
jest.mock('@supabase/ssr', () => ({ createBrowserClient: jest.fn(() => ({ auth })) }));

import {
  adoptLinkSession,
  getBrowserUser,
  hasRecoveryLinkSession,
  setPassword,
  signOutHere,
} from './browser-session';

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

describe('a session from a password-reset link', () => {
  const token = `h.${btoa(JSON.stringify({ session_id: 's-1' }))}.s`;
  const adopt = (type?: string) =>
    adoptLinkSession({ accessToken: token, refreshToken: 'ref', type });

  beforeEach(() => {
    localStorage.clear();
    auth.setSession.mockResolvedValue({ error: null });
    auth.updateUser.mockResolvedValue({ error: null });
    auth.getSession.mockResolvedValue({ data: { session: { access_token: token } } });
  });

  it('is known until the new password is saved', async () => {
    await adopt('recovery');
    await expect(hasRecoveryLinkSession()).resolves.toBe(true);
    await setPassword('abc12345');
    await expect(hasRecoveryLinkSession()).resolves.toBe(false);
  });

  it('is not an invite, a refused link, or nobody', async () => {
    await adopt('invite');
    await expect(hasRecoveryLinkSession()).resolves.toBe(false);
    auth.setSession.mockResolvedValue(REFUSED);
    await adopt('recovery');
    await expect(hasRecoveryLinkSession()).resolves.toBe(false);
    auth.getSession.mockResolvedValue({ data: { session: null } });
    await expect(hasRecoveryLinkSession()).resolves.toBe(false);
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
