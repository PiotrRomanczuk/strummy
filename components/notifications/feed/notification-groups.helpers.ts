/**
 * Day grouping for the activity feed (design v2 "Aktywność" 1a): "Dzisiaj",
 * "Wcześniej w tym tygodniu", "Starsze". Boundaries are calendar days in one
 * fixed zone, never the runtime's own, so the server render and the browser
 * agree (a UTC server would otherwise move midnight by 1–2 hours).
 */

export const NOTIFICATIONS_TIME_ZONE = 'Europe/Warsaw';

export type DayGroupKey = 'today' | 'week' | 'older';

export type DayGroup<T> = { key: DayGroupKey; items: T[] };

type DayParts = { year: number; month: number; day: number; weekday: number };

const WEEKDAYS: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: NOTIFICATIONS_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
});

const dayParts = (date: Date): DayParts => {
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: WEEKDAYS[parts.weekday] ?? 0,
  };
};

/** Whole calendar days as a number comparable across months (UTC-based, no DST drift). */
const dayNumber = ({ year, month, day }: DayParts): number =>
  Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);

/** The group of one timestamp relative to `now`. Weeks start on Monday. */
export const groupKeyFor = (iso: string, now: Date): DayGroupKey => {
  const created = Date.parse(iso);
  if (Number.isNaN(created)) return 'older';
  const today = dayParts(now);
  const daysAgo = dayNumber(today) - dayNumber(dayParts(new Date(created)));
  if (daysAgo <= 0) return 'today';
  return daysAgo <= today.weekday ? 'week' : 'older';
};

/** Splits rows (newest first) into the non-empty groups, in display order. */
export const groupByDay = <T extends { created_at: string }>(
  items: T[],
  now: Date
): DayGroup<T>[] => {
  const buckets: Record<DayGroupKey, T[]> = { today: [], week: [], older: [] };
  for (const item of items) buckets[groupKeyFor(item.created_at, now)].push(item);
  return (['today', 'week', 'older'] as const)
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({ key, items: buckets[key] }));
};

/** "dzisiaj" and "w tym tygodniu" (this calendar week, today included). */
export const countDigest = (
  items: { created_at: string }[],
  now: Date
): { today: number; week: number } => {
  let today = 0;
  let week = 0;
  for (const item of items) {
    const key = groupKeyFor(item.created_at, now);
    if (key === 'today') today += 1;
    if (key !== 'older') week += 1;
  }
  return { today, week };
};
