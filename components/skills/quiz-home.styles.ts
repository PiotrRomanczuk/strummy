/** Shared Tailwind class strings of the quiz home. Tokens switch with the theme, so no `dark:` pairs are needed. */

export const QUIZ_EYEBROW =
  'font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.12em] text-[var(--ink-4)]';

export const QUIZ_CARD = 'rounded-xl border border-[var(--rule)] bg-[var(--card)]';

export const QUIZ_GOLD_WASH =
  'border-[var(--gold-dim)] bg-gradient-to-br from-[var(--gold-tint)] to-[var(--card)]';

export const QUIZ_SERIF = 'font-[family-name:var(--serif)]';

export const TONE_CLASS = {
  bad: 'text-[var(--danger)]',
  warn: 'text-[var(--gold-2)]',
  good: 'text-[var(--success)]',
} as const;
