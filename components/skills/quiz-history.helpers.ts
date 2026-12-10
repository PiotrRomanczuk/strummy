import type { ChordMastery } from '@/lib/services/chord-quiz-history-queries';

export const MASTERY_LIMIT = 12;
export type MasteryMode = 'weakest' | 'best';
export type RingTone = 'success' | 'gold' | 'danger';

/** Heat level 0-4 of one day by its answer count. */
export const heatLevel = (n: number): 0 | 1 | 2 | 3 | 4 =>
  n === 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : 4;

/** Ring colour: >= 90% green, >= 60% gold, below red. */
export const ringTone = (pct: number): RingTone =>
  pct >= 90 ? 'success' : pct >= 60 ? 'gold' : 'danger';

/** 12 weakest (lowest accuracy first) or 12 best chords; ties go to more attempts. */
export function pickMastery<T extends ChordMastery>(chords: T[], mode: MasteryMode): T[] {
  const sorted = [...chords].sort((a, b) =>
    mode === 'weakest'
      ? a.pct - b.pct || b.attempts - a.attempts
      : b.pct - a.pct || b.attempts - a.attempts
  );
  return sorted.slice(0, MASTERY_LIMIT);
}

/** Calendar date (UTC-safe, local midnight based) of heatmap cell `weekIndex`/`dayIndex`. */
export function cellDate(now: Date, weekCount: number, weekIndex: number, dayIndex: number): Date {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - (weekCount - 1 - weekIndex) * 7);
  monday.setDate(monday.getDate() + dayIndex);
  return monday;
}

/** True when the cell lies after today (not yet played). */
export const isFutureCell = (date: Date, now: Date): boolean => date.getTime() > now.getTime();
