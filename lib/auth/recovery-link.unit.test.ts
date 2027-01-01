/** @jest-environment jsdom */
import { forgetRecoveryLink, isFromRecoveryLink, rememberRecoveryLink } from './recovery-link';

const tokenOf = (claims: object) =>
  `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const LINK = tokenOf({ session_id: 's-1', user_metadata: { full_name: 'Żółć ?>' } });

beforeEach(() => localStorage.clear());

it('knows the session of the link, also after its token was refreshed, and no other', () => {
  rememberRecoveryLink(LINK);
  expect(isFromRecoveryLink(LINK)).toBe(true);
  expect(isFromRecoveryLink(tokenOf({ session_id: 's-1', iat: 2 }))).toBe(true);
  expect(isFromRecoveryLink(tokenOf({ session_id: 's-2' }))).toBe(false);
});

it('forgets it once the password is saved', () => {
  rememberRecoveryLink(LINK);
  forgetRecoveryLink();
  expect(isFromRecoveryLink(LINK)).toBe(false);
});

it('never takes a missing session or an unreadable token for the link', () => {
  for (const token of [undefined, '', 'not-a-token', 'h.%%%.s', tokenOf({ sub: 'u' })]) {
    if (token !== undefined) rememberRecoveryLink(token);
    expect(isFromRecoveryLink(token)).toBe(false);
  }
});

it('keeps only the id of the session, never the token', () => {
  rememberRecoveryLink(LINK);
  expect(Object.values(localStorage)).toEqual(['s-1']);
});

it('is quiet where the browser blocks storage', () => {
  const blocked = () => {
    throw new Error('denied');
  };
  const spies = (['getItem', 'setItem', 'removeItem'] as const).map((method) =>
    jest.spyOn(Storage.prototype, method).mockImplementation(blocked)
  );
  expect(() => rememberRecoveryLink(LINK)).not.toThrow();
  expect(isFromRecoveryLink(LINK)).toBe(false);
  expect(() => forgetRecoveryLink()).not.toThrow();
  spies.forEach((spy) => spy.mockRestore());
});
