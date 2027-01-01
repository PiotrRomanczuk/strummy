import type { RefinementCtx } from 'zod';

const EARLIEST_YEAR = 1900;
const LATEST_YEAR = 2100;

/** True for a real calendar day written YYYY-MM-DD, in the years 1900..2100. */
export function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < EARLIEST_YEAR || year > LATEST_YEAR) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * `superRefine` step for a schema that carries the intake `startDate`: the
 * pattern alone lets `2026-13-45` through, which Postgres then refuses as a
 * 500. Empty (and absent) means "no date".
 */
export function refineStartDate(body: { startDate?: string | null }, ctx: RefinementCtx): void {
  if (body.startDate && !isCalendarDate(body.startDate)) {
    ctx.addIssue({
      code: 'custom',
      path: ['startDate'],
      message: 'Start date must be a real date between 1900 and 2100',
    });
  }
}
