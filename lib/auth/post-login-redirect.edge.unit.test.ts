/**
 * @jest-environment node
 *
 * Edge cases of postLoginPath (basic cases: __tests__/post-login-redirect.test.ts).
 * Runs on Node's URL parser, the one the server and proxy use.
 */
import { postLoginPath } from './post-login-redirect';

const HOSTILE: Array<[string, string]> = [
  ['a tab between the slashes', '/\t/evil.example'],
  ['encoded slashes', '/%2F%2Fevil.example'],
  ['an encoded traversal out of the dashboard', '/dashboard/%2e%2e/admin'],
  ['a traversal into a protocol-relative path', '/dashboard/..//evil.example'],
  ['a javascript: URL', 'javascript:alert(1)'],
  ['userinfo glued to the dashboard', '/dashboard@evil.example'],
  ['full-width slashes', '／／evil.example'],
];

const SAME_SITE: Array<[string, string]> = [
  ['encoded slashes inside the dashboard', '/dashboard/%2F%2Fevil.example'],
  ['an absolute URL in the query', '/dashboard?next=https://evil.example'],
];

const hasControlCharacter = (value: string) =>
  [...value].some((char) => char.charCodeAt(0) < 0x20 || char === '\\');

describe('postLoginPath — hostile targets fall back to /dashboard', () => {
  it.each(HOSTILE)('%s', (_label, raw) => {
    expect(postLoginPath(raw)).toBe('/dashboard');
  });
});

describe('postLoginPath — odd but same-site targets stay paths on this site', () => {
  it.each(SAME_SITE)('%s is kept as it is', (_label, raw) => {
    expect(postLoginPath(raw)).toBe(raw);
  });

  it('every result is a dashboard path: one leading slash, no backslash or control character', () => {
    [...HOSTILE, ...SAME_SITE].forEach(([, raw]) => {
      const result = postLoginPath(raw);
      expect(result).toMatch(/^\/dashboard(?=$|[/?#])/);
      expect(hasControlCharacter(result)).toBe(false);
    });
  });

  it('keeps a 100 000-character query intact', () => {
    const raw = `/dashboard/songs?q=${'a'.repeat(100_000)}`;
    expect(postLoginPath(raw)).toBe(raw);
  });

  it('does not judge roles: an admin page is returned and its own gate decides', () => {
    expect(postLoginPath('/dashboard/admin')).toBe('/dashboard/admin');
  });
});

describe('postLoginPath — extra allowed paths match exactly', () => {
  it('falls back for an allowed path with a trailing slash', () => {
    expect(postLoginPath('/reset-password/', ['/reset-password'])).toBe('/dashboard');
  });
});
