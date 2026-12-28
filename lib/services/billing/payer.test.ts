import { payerEmailOf, payerIdOf } from './payer';

describe('payerIdOf', () => {
  it('is the linked parent, otherwise the student', () => {
    expect(payerIdOf({ id: 'child', parent_id: 'parent' })).toBe('parent');
    expect(payerIdOf({ id: 'adult', parent_id: null })).toBe('adult');
  });
});

describe('payerEmailOf', () => {
  const placeholder = 'shadow_0a1b@placeholder.com';

  it('uses the address of an account that signs in', () => {
    expect(
      payerEmailOf({
        is_shadow: false,
        email: 'jan@example.test',
        invite_email: 'old@example.test',
      })
    ).toBe('jan@example.test');
  });

  it('uses the invitation address before the first sign-in, never the placeholder', () => {
    expect(
      payerEmailOf({ is_shadow: true, email: placeholder, invite_email: 'jan@example.test' })
    ).toBe('jan@example.test');
    expect(payerEmailOf({ is_shadow: true, email: placeholder, invite_email: null })).toBeNull();
  });
});
