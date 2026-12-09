/** Pure helpers for the quiz home (`/dashboard/skills`): Polish number formats, accuracy tone. */

const PL = 'pl-PL';

/** `1340` → `1 340` (pl-PL does not group four-digit numbers on its own). */
export const formatXp = (xp: number): string =>
  new Intl.NumberFormat(PL, { useGrouping: 'always' }).format(xp);

/** `3400` → `3,4 s`; `null` (no answers yet) → `—`. */
export const formatSeconds = (ms: number | null): string => {
  if (ms == null) return '—';
  const seconds = new Intl.NumberFormat(PL, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ms / 1000);
  return `${seconds} s`;
};

export type AccuracyTone = 'bad' | 'warn' | 'good';

/** < 60% red, < 90% gold, the rest green. */
export const accuracyTone = (pct: number): AccuracyTone =>
  pct < 60 ? 'bad' : pct < 90 ? 'warn' : 'good';

/** Share of the daily XP goal reached, 0–1. */
export const goalShare = (xpToday: number, goal: number): number =>
  goal > 0 ? Math.min(1, Math.max(0, xpToday / goal)) : 0;
