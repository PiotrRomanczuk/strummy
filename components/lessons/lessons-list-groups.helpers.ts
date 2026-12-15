/**
 * Week grouping and day-cell helpers for the lessons list (design v2, 1a):
 * "Nadchodzące" / "Ten tydzień · 7–13 grudnia" / "Wcześniej".
 *
 * Weeks run Monday to Sunday in the server's local time, the same clock the
 * date column prints in. Row order is whatever the query returned; grouping
 * only cuts the sequence into runs, so a sorted list never gets reshuffled.
 */

export type WeekBucket = 'upcoming' | 'thisWeek' | 'earlier';

export type LessonGroup<T> = { bucket: WeekBucket; items: T[] };

/** Moment the list is rendered at; one call site so tests can pin the clock. */
export const currentTime = (): Date => new Date();

const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Monday 00:00 of the week containing `d`. */
export const weekStart = (d: Date): Date => {
  const day = startOfDay(d);
  const sinceMonday = (day.getDay() + 6) % 7;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - sinceMonday);
};

export const bucketFor = (iso: string, now: Date): WeekBucket => {
  const start = weekStart(now);
  const nextStart = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  const at = new Date(iso).getTime();
  if (at < start.getTime()) return 'earlier';
  return at < nextStart.getTime() ? 'thisWeek' : 'upcoming';
};

/** Cuts `items` into consecutive runs of the same week bucket. */
export const groupByWeek = <T extends { scheduledAt: string }>(
  items: T[],
  now: Date
): LessonGroup<T>[] => {
  const groups: LessonGroup<T>[] = [];
  for (const item of items) {
    const bucket = bucketFor(item.scheduledAt, now);
    const last = groups[groups.length - 1];
    if (last && last.bucket === bucket) last.items.push(item);
    else groups.push({ bucket, items: [item] });
  }
  return groups;
};

/** "7–13 grudnia" (same month) or "28 grudnia – 3 stycznia": Monday to Sunday of this week. */
export const weekRangeLabel = (now: Date, locale: string): string => {
  const from = weekStart(now);
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6);
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).formatRange(from, to);
};

const sameDay = (a: Date, b: Date): boolean => startOfDay(a).getTime() === startOfDay(b).getTime();

/** Date cell: "9 gru" over "śr", plus whether the lesson is today. */
export const dayCell = (
  iso: string,
  now: Date,
  locale: string
): { day: string; weekday: string; isToday: boolean } => {
  const d = new Date(iso);
  const clean = (s: string) => s.replace(/\.$/, '');
  return {
    day: clean(d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })),
    weekday: clean(d.toLocaleDateString(locale, { weekday: 'short' })),
    isToday: sameDay(d, now),
  };
};

/** A lesson still marked "scheduled" whose time has passed (nobody confirmed it). */
export const isOverdue = (status: string, scheduledAt: string, now: Date): boolean =>
  status.toLowerCase() === 'scheduled' && new Date(scheduledAt).getTime() < now.getTime();
