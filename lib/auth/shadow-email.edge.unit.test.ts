/**
 * Edge cases of the shadow-profile e-mail helpers (basic cases:
 * __tests__/shadow-email.test.ts). The invite address decides who receives the
 * link that claims an account, so a placeholder must never be chosen and a
 * look-alike must never be taken for a placeholder.
 */
import { isShadowPlaceholderEmail, shadowInviteAddress } from './shadow-email';

const PLACEHOLDER = 'shadow_a1b2c3d4-e5f6-7890-abcd-ef1234567890@placeholder.com';
const REAL = 'student@example.com';
const INVITED = 'invited@example.com';

describe('isShadowPlaceholderEmail — look-alikes are not placeholders', () => {
  it.each([
    ['a trailing newline', `${PLACEHOLDER}\n`],
    ['the placeholder domain as a subdomain', `${PLACEHOLDER}.evil.example`],
    [
      'any character in place of the dot',
      PLACEHOLDER.replace('placeholder.com', 'placeholderxcom'),
    ],
  ])('%s', (_label, email) => {
    expect(isShadowPlaceholderEmail(email)).toBe(false);
  });
});

describe('shadowInviteAddress — which address gets the claim link', () => {
  it.each<[string, { email?: string | null; invite_email: string | null }, string | null]>([
    ['invite_email wins over a real email', { email: REAL, invite_email: INVITED }, INVITED],
    ['an empty invite_email falls back to a real email', { email: REAL, invite_email: '' }, REAL],
    ['a placeholder email is never used', { email: PLACEHOLDER, invite_email: null }, null],
  ])('%s', (_label, profile, expected) => {
    expect(shadowInviteAddress(profile)).toBe(expected);
  });
});
