/** Rules mirror `StrongPasswordSchema` (schemas/AuthSchema.ts): 8+ chars, a letter, a digit. */
export type PasswordRule = { id: 'length' | 'letter' | 'number'; isMet: boolean };

export const getPasswordRules = (password: string): PasswordRule[] => [
  { id: 'length', isMet: password.length >= 8 },
  { id: 'letter', isMet: /[a-zA-Z]/.test(password) },
  { id: 'number', isMet: /[0-9]/.test(password) },
];

/** 0–4 meter segments: one per rule met, the fourth for a long password that meets all. */
export const getStrengthLevel = (password: string): number => {
  const metCount = getPasswordRules(password).filter((rule) => rule.isMet).length;
  return metCount === 3 && password.length >= 10 ? 4 : metCount;
};

export type InviteUser = { email: string; firstName: string | null };

type UserLike = { email?: string | null; user_metadata?: Record<string, unknown> | null };

/** First word of `user_metadata.full_name`; null when the invite carries no name. */
export const toInviteUser = (user: UserLike | null | undefined): InviteUser => {
  const fullName = user?.user_metadata?.full_name;
  const firstName = typeof fullName === 'string' ? (fullName.trim().split(/\s+/)[0] ?? '') : '';
  return { email: user?.email ?? '', firstName: firstName || null };
};
