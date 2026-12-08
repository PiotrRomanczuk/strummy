/**
 * @jest-environment node
 *
 * Edge cases of isRecoverySession (basic cases: recovery-session.unit.test.ts).
 * The token passed in comes from the code exchange, so only the shape of its
 * claims is in question here: anything unexpected must read as "not recovery".
 */
import { isRecoverySession } from './recovery-session';

const withPayload = (json: string) => `h.${Buffer.from(json).toString('base64url')}.s`;
const withClaims = (claims: unknown) => withPayload(JSON.stringify(claims));

describe('isRecoverySession — claims in unexpected shapes are not recovery', () => {
  it.each([
    ['an empty amr list', withClaims({ amr: [] })],
    ['a null first amr entry', withClaims({ amr: [null, { method: 'recovery' }] })],
    ['claims that are JSON null', withPayload('null')],
    ['valid base64url that is not JSON', withPayload('not json at all')],
    [
      'amr smuggled through __proto__',
      withPayload('{"__proto__":{"amr":[{"method":"recovery"}]}}'),
    ],
  ])('%s', (_label, token) => {
    expect(isRecoverySession(token)).toBe(false);
  });

  it('does not throw on a 100 000-character token', () => {
    const token = `h.${'A'.repeat(100_000)}.s`;
    expect(() => isRecoverySession(token)).not.toThrow();
    expect(isRecoverySession(token)).toBe(false);
  });
});
