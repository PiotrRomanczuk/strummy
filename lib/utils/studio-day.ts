/**
 * Calendar days on the studio's clock, as `YYYY-MM-DD`. Every screen says
 * "today" in this zone, so a practice session belongs to the day the student
 * saw on the clock; the UTC day changes at 01:00 (in summer 02:00) at night in
 * Warsaw. The zone is named here, not taken from the process: the same answer
 * on the server, in the browser and in tests.
 */
const DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Warsaw',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The studio's calendar day at an instant. */
export const studioDay = (at: string | Date): string => DAY.format(new Date(at));

/** A day moved by whole days. Counts on the calendar, so a day of 23 or 25 hours is one day. */
export const shiftDay = (day: string, by: number): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
};

/** The last `count` days, oldest first; the last one is today. */
export const lastStudioDays = (count: number, now: Date): string[] =>
  Array.from({ length: count }, (_, i) => shiftDay(studioDay(now), i + 1 - count));

/**
 * Where a query for whole days starts: midnight in Warsaw is 23:00 or (in
 * summer) 22:00 UTC of the day before. Up to an hour early, so whoever reads
 * the rows still sorts them by `studioDay`.
 */
export const studioDayQueryStart = (day: string): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) - 2 * 3_600_000).toISOString();
