/** Inputs the AI assignment draft takes from the form, instead of fixed guesses. */

const LEVEL_ORDER = ['beginner', 'novice', 'intermediate', 'advanced'] as const;

/**
 * The lowest known level among the picked students, so one draft suits all of
 * them; undefined when none of them has a level on record.
 */
export function lowestLevel(levels: (string | null | undefined)[]): string | undefined {
  const ranks = levels
    .map((level) => LEVEL_ORDER.indexOf(level as (typeof LEVEL_ORDER)[number]))
    .filter((rank) => rank >= 0);
  return ranks.length > 0 ? LEVEL_ORDER[Math.min(...ranks)] : undefined;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Calendar days until the due date as the draft prompt reads it ("5 days");
 * undefined with no date, and "1 day" for a date that is today or past.
 */
export function timeUntilDue(dueDate: string, now: Date = new Date()): string | undefined {
  if (!dueDate) return undefined;
  const due = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(due.getTime())) return undefined;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.max(1, Math.round((due.getTime() - today.getTime()) / DAY_MS));
  return days === 1 ? '1 day' : `${days} days`;
}
