/** Tailwind class strings of the quiz round. Strummy tokens switch with the theme, so no `dark:` pairs. */

export const ROUND_EYEBROW =
  'font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]';

export const ROUND_CARD = 'rounded-xl border border-[var(--rule)] bg-[var(--card)]';

export const ROUND_SERIF = 'font-[family-name:var(--serif)]';

export const ROUND_FOCUS =
  'outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--gold)]/50';

/** Border, wash and text colour of an answer after the reveal. */
export const CHOICE_TONE = {
  idle: 'border-[var(--rule)] bg-[var(--card)] hover:border-[var(--gold)] hover:bg-[var(--gold-tint)]',
  good: 'border-[var(--success)] bg-[var(--success)]/10 ring-1 ring-[var(--success)]',
  bad: 'border-[var(--danger)] bg-[var(--danger)]/10 ring-1 ring-[var(--danger)]',
  dim: 'border-[var(--rule)] bg-[var(--card)] opacity-70',
} as const;

export type ChoiceTone = keyof typeof CHOICE_TONE;

export const choiceTone = (
  revealed: boolean,
  isCorrect: boolean,
  isSelected: boolean
): ChoiceTone => {
  if (!revealed) return 'idle';
  if (isCorrect) return 'good';
  return isSelected ? 'bad' : 'dim';
};

/** Verdict key for a finished round: 100 → perfect, 80+ → strong, 50+ → solid. */
export const verdictKey = (score: number, total: number, isOutOfHearts: boolean) => {
  if (isOutOfHearts) return 'resultsOutOfHearts';
  if (score === total) return 'resultsPerfect';
  if (score >= total * 0.8) return 'resultsStrong';
  if (score >= total * 0.5) return 'resultsSolid';
  return 'resultsKeepAt';
};
