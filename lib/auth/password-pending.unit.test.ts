import type { UserIdentity } from '@supabase/supabase-js';

import {
  hasProviderIdentity,
  isPasswordPending,
  PASSWORD_PENDING_CLEARED,
} from './password-pending';

describe('isPasswordPending', () => {
  it('is true only for an explicit pending flag', () => {
    expect(isPasswordPending({ user_metadata: { password_pending: true } })).toBe(true);
    expect(isPasswordPending({ user_metadata: PASSWORD_PENDING_CLEARED })).toBe(false);
    // Accounts invited before #3732, and everyone who signed up themselves.
    expect(isPasswordPending({ user_metadata: {} })).toBe(false);
    expect(isPasswordPending({ user_metadata: { password_pending: 'true' } })).toBe(false);
    expect(isPasswordPending(null)).toBe(false);
  });

  it('reads the flag from the server session user as well', () => {
    expect(isPasswordPending({ metadata: { password_pending: true } })).toBe(true);
    expect(isPasswordPending({ metadata: PASSWORD_PENDING_CLEARED })).toBe(false);
    expect(isPasswordPending({ metadata: {} })).toBe(false);
  });
});

describe('hasProviderIdentity', () => {
  const ids = (...providers: string[]) =>
    providers.map((provider) => ({ provider }) as UserIdentity);

  it('is true when any sign-in other than e-mail exists', () => {
    expect(hasProviderIdentity({ identities: ids('email', 'google') })).toBe(true);
    expect(hasProviderIdentity({ identities: ids('google') })).toBe(true);
  });

  it('is false for e-mail only, no identities, or no user', () => {
    expect(hasProviderIdentity({ identities: ids('email') })).toBe(false);
    expect(hasProviderIdentity({ identities: [] })).toBe(false);
    expect(hasProviderIdentity({})).toBe(false);
    expect(hasProviderIdentity(null)).toBe(false);
  });
});
