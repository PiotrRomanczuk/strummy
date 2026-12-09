/**
 * @jest-environment node
 *
 * Edge cases of the Google OAuth `state` helpers. The state carries no
 * timestamp (the cookie holds it next to the owner's auth id): expiry is the
 * cookie's Max-Age and single use is the callback clearing the cookie, so
 * neither is decided here.
 */
import {
  isOAuthStateValid,
  newOAuthState,
  oauthStateCookieOptions,
  oauthStateCookieValue,
  parseOAuthStateCookie,
} from './google-oauth-state';

describe('oauthStateCookieValue / parseOAuthStateCookie', () => {
  const owner = '45085573-07bc-475b-b8f2-baeae18ffb4e';

  it('round-trips the owner and the state', () => {
    const state = newOAuthState();
    expect(parseOAuthStateCookie(oauthStateCookieValue(owner, state))).toEqual({ owner, state });
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['a bare state with no owner (the old cookie shape)', newOAuthState()],
    ['an owner with no state', `${owner}.`],
    ['a state with no owner', `.${newOAuthState()}`],
  ])('rejects a cookie that is %s', (_label, value) => {
    expect(parseOAuthStateCookie(value)).toBeNull();
  });
});

describe('newOAuthState', () => {
  it('is 32 random bytes as unpadded base64url, fresh on every call', () => {
    const states = Array.from({ length: 50 }, () => newOAuthState());

    states.forEach((state) => {
      expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(Buffer.from(state, 'base64url')).toHaveLength(32);
    });
    expect(new Set(states).size).toBe(states.length);
  });
});

describe('oauthStateCookieOptions', () => {
  it('stays httpOnly, Lax and scoped to the callback whatever the scheme; max-age 0 expires it', () => {
    const common = { httpOnly: true, sameSite: 'lax', path: '/api/oauth2/callback' };

    expect(oauthStateCookieOptions(true)).toEqual({ ...common, secure: true, maxAge: 600 });
    expect(oauthStateCookieOptions(false)).toEqual({ ...common, secure: false, maxAge: 600 });
    expect(oauthStateCookieOptions(true, 0).maxAge).toBe(0);
  });
});

describe('isOAuthStateValid', () => {
  const state = newOAuthState();
  const swapFirst = (value: string) => `${value[0] === 'A' ? 'B' : 'A'}${value.slice(1)}`;

  it('accepts the exact value from the cookie', () => {
    expect(isOAuthStateValid(state, `${state}`)).toBe(true);
  });

  it.each([
    ['one character changed', () => swapFirst(state)],
    ['truncated by one character', () => state.slice(0, -1)],
    ['with extra data appended', () => `${state}.extra`],
  ])('rejects the state %s', (_label, tampered) => {
    const value = tampered();
    expect(value).not.toBe(state);
    expect(isOAuthStateValid(value, state)).toBe(false);
  });

  it.each([
    ['the cookie is missing', state, undefined],
    ['both values are missing', undefined, undefined],
  ])('rejects when %s', (_label, fromQuery, fromCookie) => {
    expect(isOAuthStateValid(fromQuery, fromCookie)).toBe(false);
  });
});
