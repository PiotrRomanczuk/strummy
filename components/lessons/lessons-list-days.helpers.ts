/**
 * Day grouping for the phone list (design v2, 1d). Days are compared by their
 * local year/month/day numbers, never by a formatted string.
 */

export type DayGroup<T> = { key: string; iso: string; items: T[] };

const dayKey = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Cuts `items` into consecutive runs on the same calendar day. */
export const groupByDay = <T extends { scheduledAt: string }>(items: T[]): DayGroup<T>[] => {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const key = dayKey(item.scheduledAt);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, iso: item.scheduledAt, items: [item] });
  }
  return groups;
};

/** "wt 8 gru" — weekday and day for a group heading. */
export const dayHeading = (iso: string, locale: string): string => {
  const d = new Date(iso);
  const clean = (s: string) => s.replace(/\.$/, '');
  return `${clean(d.toLocaleDateString(locale, { weekday: 'short' }))} ${clean(
    d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  )}`;
};
