import {
  getPasswordRules,
  getStrengthLevel,
  toInviteUser,
} from '@/components/auth/accept-invitation.helpers';

describe('accept-invitation helpers', () => {
  it('mirrors StrongPasswordSchema: 8 chars, a letter, a digit', () => {
    const met = (p: string) =>
      getPasswordRules(p)
        .filter((r) => r.isMet)
        .map((r) => r.id);
    expect(met('')).toEqual([]);
    expect(met('abcdefgh')).toEqual(['length', 'letter']);
    expect(met('1234')).toEqual(['number']);
    expect(met('abcd1234')).toEqual(['length', 'letter', 'number']);
  });

  it('fills the 4th segment only for a long password meeting all rules', () => {
    expect(getStrengthLevel('abcd1234')).toBe(3);
    expect(getStrengthLevel('abcd123456')).toBe(4);
    expect(getStrengthLevel('abc')).toBe(1);
  });

  it('takes the first name from metadata.full_name', () => {
    expect(
      toInviteUser({ email: 'anna@example.com', metadata: { full_name: ' Anna  Kowalska ' } })
    ).toEqual({
      email: 'anna@example.com',
      firstName: 'Anna',
    });
    expect(toInviteUser({ email: 'anna@example.com', metadata: {} }).firstName).toBeNull();
    expect(toInviteUser(null)).toEqual({ email: '', firstName: null });
  });
});
