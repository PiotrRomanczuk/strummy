/**
 * Chord-quiz game layer from the Claude Design quiz screens — XP, levels,
 * daily goal, day streak and hearts — all derived from `chord_quiz_attempts`,
 * so there is no separate state to keep in sync.
 */

export const XP_PER_CORRECT = 10;
export const XP_PER_LEVEL = 250;
export const DAILY_XP_GOAL = 40;
export const HEARTS_PER_SESSION = 5;

const DAY_MS = 86_400_000;

export const xpFor = (correctAnswers: number): number => correctAnswers * XP_PER_CORRECT;

/** Level 1 starts at 0 XP; each level needs another XP_PER_LEVEL. */
export const levelFor = (xp: number): { level: number; toNext: number } => {
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  return { level, toNext: level * XP_PER_LEVEL - xp };
};

/** Hearts left after `wrong` misses in a session. */
export const heartsLeft = (wrong: number): number => Math.max(0, HEARTS_PER_SESSION - wrong);

/** One day of play: a Warsaw calendar day (`YYYY-MM-DD`) and what was answered on it. */
export type QuizDay = { day: string; answers: number; correct: number; rounds: number };

/** The Warsaw calendar day of a moment, whatever zone the process runs in. */
export const warsawDay = (at: Date): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);

/**
 * A calendar day as a whole number, so the day before is always one less. Going
 * back 24 hours instead skipped or repeated a day when the clocks changed.
 */
const dayNumber = (day: string): number => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

/**
 * Consecutive days with at least one answer, ending today — or yesterday when
 * today has none yet (the streak is still alive until midnight).
 */
export const quizStreak = (days: string[], today: string): number => {
  const played = new Set(days.map(dayNumber));
  let cursor = dayNumber(today);
  if (!played.has(cursor)) cursor -= 1;
  let streak = 0;
  while (played.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
};

/** Longest run of consecutive days in the whole history. */
export const bestStreak = (days: string[]): number => {
  const played = [...new Set(days.map(dayNumber))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  played.forEach((day, i) => {
    run = i > 0 && day - played[i - 1] === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
};

/** Answers per day in `weekCount` columns, Monday to Sunday; the last column holds today. */
export const heatmapWeeks = (days: QuizDay[], today: string, weekCount: number): number[][] => {
  const weekday = (dayNumber(today) + 3) % 7; // 1970-01-01 was a Thursday; Monday is 0
  const start = dayNumber(today) - weekday - (weekCount - 1) * 7;
  const weeks = Array.from({ length: weekCount }, () => Array<number>(7).fill(0));
  for (const { day, answers } of days) {
    const index = dayNumber(day) - start;
    if (index >= 0 && index < weekCount * 7) weeks[Math.floor(index / 7)][index % 7] = answers;
  }
  return weeks;
};

/** Totals over the last `count` calendar days, today included. */
export const totalOfLastDays = (days: QuizDay[], today: string, count: number) => {
  const total = { answers: 0, correct: 0, rounds: 0 };
  for (const day of days) {
    if (dayNumber(day.day) <= dayNumber(today) - count) continue;
    total.answers += day.answers;
    total.correct += day.correct;
    total.rounds += day.rounds;
  }
  return total;
};
