import { isPasswordPending, PASSWORD_PENDING_CLEARED } from './password-pending';

describe('isPasswordPending', () => {
  it('is true only for an explicit pending flag', () => {
    expect(isPasswordPending({ user_metadata: { password_pending: true } })).toBe(true);
    expect(isPasswordPending({ user_metadata: PASSWORD_PENDING_CLEARED })).toBe(false);
    // Accounts invited before #3732, and everyone who signed up themselves.
    expect(isPasswordPending({ user_metadata: {} })).toBe(false);
    expect(isPasswordPending({ user_metadata: { password_pending: 'true' } })).toBe(false);
    expect(isPasswordPending(null)).toBe(false);
  });
});
