/** The lists themselves are read from a real database: teacher-dashboard-backfill-queries.rls.test.ts. */
import { calcUtilization } from './teacher-dashboard-backfill-queries';

const week = (counts: number[]) =>
  counts.map((count, i) => ({
    weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i],
    count,
    date: `2026-07-${20 + i}`,
    isToday: false,
  }));

describe('calcUtilization', () => {
  it.each([
    ['eight lessons of 45 minutes', [4, 0, 4, 0, 0, 0, 0], 6, 15],
    ['a lesson at the weekend counts too', [0, 0, 0, 0, 0, 1, 1], 1.5, 4],
    ['an empty week', [0, 0, 0, 0, 0, 0, 0], 0, 0],
    ['more lessons than the nominal week holds', [12, 12, 12, 12, 12, 0, 0], 45, 113],
  ])('%s', (_case, counts, bookedHours, pct) => {
    expect(calcUtilization(week(counts))).toEqual({ bookedHours, nominalHours: 40, pct });
  });
});
