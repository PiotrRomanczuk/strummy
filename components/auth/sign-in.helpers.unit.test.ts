import { urlErrorMessageKey } from './sign-in.helpers';

describe('urlErrorMessageKey', () => {
  it.each([
    ['account_deactivated', 'accountDeactivated'],
    ['profile_unavailable', 'profileUnavailable'],
  ])('maps %s', (code, key) => {
    expect(urlErrorMessageKey(code)).toBe(key);
  });

  it.each([[null], [''], ['forbidden'], ['__proto__'], ['toString']])(
    'returns null for %s',
    (code) => {
      expect(urlErrorMessageKey(code)).toBeNull();
    }
  );
});
