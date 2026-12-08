/**
 * @jest-environment node
 *
 * Edge cases of strayAuthCodeRedirect (basic cases: stray-auth-code.unit.test.ts).
 * Whatever reaches the home page as `?code=`, the result is either null or a
 * path to this site's callback carrying one well-formed code.
 */
import { strayAuthCodeRedirect } from './stray-auth-code';

const CODE = '5b1f0c7e-2d34-4c8a-9a51-0e6f3b7d1a22';
const query = (code: string) => `?code=${code}`;

describe('strayAuthCodeRedirect — length bounds', () => {
  it.each([
    [15, false],
    [16, true],
    [128, true],
    [129, false],
  ])('a %i-character code is forwarded: %s', (length, isForwarded) => {
    const code = 'a'.repeat(length);
    const expected = isForwarded ? `/auth/callback?code=${code}` : null;
    expect(strayAuthCodeRedirect('/', query(code))).toBe(expected);
  });
});

describe('strayAuthCodeRedirect — hostile codes are ignored', () => {
  it.each([
    ['encoded slashes', `..%2F..%2F${CODE}`],
    ['an encoded newline', `${CODE}%0A`],
  ])('%s', (_label, code) => {
    expect(strayAuthCodeRedirect('/', query(code))).toBeNull();
  });

  it('carries only the code on, dropping any redirect target next to it', () => {
    const search = `?code=${CODE}&next=//evil.example&redirect_to=https://evil.example`;
    expect(strayAuthCodeRedirect('/', search)).toBe(`/auth/callback?code=${CODE}`);
  });
});
