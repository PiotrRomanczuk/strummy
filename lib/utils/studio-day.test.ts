import { lastStudioDays, shiftDay, studioDay, studioDayQueryStart } from './studio-day';

describe('studioDay', () => {
  it.each([
    // [what, instant, the day in Warsaw]
    ['the last minute of a winter day', '2026-12-23T22:59:00Z', '2026-12-23'],
    ['midnight in winter (UTC+1)', '2026-12-23T23:00:00Z', '2026-12-24'],
    ['the last minute of a summer day', '2026-07-23T21:59:00Z', '2026-07-23'],
    ['midnight in summer (UTC+2)', '2026-07-23T22:00:00Z', '2026-07-24'],
    ['New Year', '2026-12-31T23:00:00Z', '2027-01-01'],
    ['the leap day', '2028-02-28T23:30:00Z', '2028-02-29'],
  ])('%s', (_what, at, day) => {
    expect(studioDay(at)).toBe(day);
    expect(studioDay(new Date(at))).toBe(day);
  });

  it('gives each day of a clock change its real length', () => {
    const hoursOf = (day: string, from: string) =>
      Array.from({ length: 72 }, (_, h) =>
        studioDay(new Date(Date.parse(from) + h * 3_600_000))
      ).filter((d) => d === day).length;
    expect(hoursOf('2026-10-25', '2026-10-24T00:00:00Z')).toBe(25);
    expect(hoursOf('2027-03-28', '2027-03-27T00:00:00Z')).toBe(23);
  });
});

describe('lastStudioDays', () => {
  it('ends today and has every day once, at any hour of the weeks around a clock change', () => {
    for (const from of ['2026-10-20T00:15:00Z', '2027-03-24T00:15:00Z']) {
      for (let hour = 0; hour < 10 * 24; hour++) {
        const now = new Date(Date.parse(from) + hour * 3_600_000);
        const days = lastStudioDays(14, now);
        expect(days.at(-1)).toBe(studioDay(now));
        expect(new Set(days).size).toBe(14);
        expect([...days].sort()).toEqual(days);
      }
    }
  });
});

describe('studioDayQueryStart', () => {
  it.each(['2026-12-24', '2026-07-24', '2026-10-25', '2027-03-28'])(
    '%s: early enough for the first minute of the day, less than two hours too early',
    (day) => {
      const start = Date.parse(studioDayQueryStart(day));
      expect(studioDay(new Date(start - 1))).toBe(shiftDay(day, -1));
      expect(studioDay(new Date(start + 2 * 3_600_000))).toBe(day);
    }
  );
});

describe('shiftDay', () => {
  it.each([
    ['2026-12-24', 0, '2026-12-24'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-02-28', 1, '2027-03-01'],
    ['2026-10-25', 1, '2026-10-26'],
    ['2026-10-26', -1, '2026-10-25'],
    ['2027-03-28', 1, '2027-03-29'],
    ['2027-03-29', -1, '2027-03-28'],
  ])('%s moved by %i is %s', (day, by, expected) => {
    expect(shiftDay(day, by)).toBe(expected);
  });
});
