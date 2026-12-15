/**
 * Weekday index (0 = Sunday) of each bar of the practice log. The bars are the
 * last `count` days, oldest first, the last one being `now`; the label itself
 * comes from the `Assignments.weekday0..6` messages, so it follows the locale.
 */
export const practiceDayWeekdays = (count: number, now: Date): number[] =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(now);
    d.setDate(now.getDate() - (count - 1 - i));
    return d.getDay();
  });
