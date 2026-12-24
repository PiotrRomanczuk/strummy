import { generateRecurringDates, formatPreviewDate } from './recurring-dates';

/** "2026-10-26 17:00", what a clock in Warsaw shows. CI runs these tests in UTC. */
const inWarsaw = (iso: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Warsaw',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));

describe('generateRecurringDates', () => {
  it('generates the correct number of dates', () => {
    const dates = generateRecurringDates({
      dayOfWeek: 2, // Tuesday
      time: '15:00',
      weeks: 4,
    });

    expect(dates).toHaveLength(4);
  });

  it('generates dates 7 days apart', () => {
    const dates = generateRecurringDates({
      dayOfWeek: 1, // Monday
      time: '10:00',
      weeks: 3,
    });

    const timestamps = dates.map((d) => new Date(d).getTime());

    // Allow for DST transitions (±1 hour from exact 7 days)
    const oneWeekMs = 7 * 24 * 60 * 60 * 1000;
    const tolerance = 60 * 60 * 1000; // 1 hour

    expect(Math.abs(timestamps[1] - timestamps[0] - oneWeekMs)).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(timestamps[2] - timestamps[1] - oneWeekMs)).toBeLessThanOrEqual(tolerance);
  });

  it('uses the correct time for all dates', () => {
    const dates = generateRecurringDates({
      dayOfWeek: 3, // Wednesday
      time: '14:30',
      weeks: 4,
    });

    for (const iso of dates) expect(inWarsaw(iso)).toMatch(/ 14:30$/);
  });

  it('respects a custom startDate', () => {
    const startDate = '2026-04-06'; // A Monday
    const dates = generateRecurringDates({
      dayOfWeek: 1,
      time: '09:00',
      weeks: 2,
      startDate,
    });

    expect(dates.map(inWarsaw)).toEqual(['2026-04-06 09:00', '2026-04-13 09:00']);
  });

  it('all generated dates land on the correct day of week', () => {
    const dates = generateRecurringDates({
      dayOfWeek: 5, // Friday
      time: '16:00',
      weeks: 6,
    });

    for (const iso of dates) {
      const d = new Date(iso);
      expect(d.getDay()).toBe(5);
    }
  });

  it('handles single week', () => {
    const dates = generateRecurringDates({
      dayOfWeek: 0, // Sunday
      time: '11:00',
      weeks: 1,
    });

    expect(dates).toHaveLength(1);
    expect(new Date(dates[0]).getDay()).toBe(0);
  });
});

// What the lesson form sends: the moment of the first lesson, as an ISO datetime.
describe('generateRecurringDates from the moment of the first lesson', () => {
  const seriesFrom = (startDate: string, weeks: number) =>
    generateRecurringDates({ dayOfWeek: 1, time: '17:00', weeks, startDate });

  it.each([
    [
      'the clocks go back',
      '2026-10-19T15:00:00.000Z',
      ['2026-10-19 17:00', '2026-10-26 17:00', '2026-11-02 17:00'],
    ],
    [
      'the clocks go forward',
      '2027-03-22T16:00:00.000Z',
      ['2027-03-22 17:00', '2027-03-29 17:00', '2027-04-05 17:00'],
    ],
    [
      'a lesson on the Sunday itself',
      '2026-10-18T08:00:00.000Z',
      ['2026-10-18 10:00', '2026-10-25 10:00'],
    ],
    [
      'New Year',
      '2026-12-22T16:00:00.000Z',
      ['2026-12-22 17:00', '2026-12-29 17:00', '2027-01-05 17:00'],
    ],
    [
      'a leap day',
      '2028-02-22T16:00:00.000Z',
      ['2028-02-22 17:00', '2028-02-29 17:00', '2028-03-07 17:00'],
    ],
    [
      'a February without one',
      '2027-02-22T16:00:00.000Z',
      ['2027-02-22 17:00', '2027-03-01 17:00'],
    ],
    ['the end of a month', '2026-08-31T15:00:00.000Z', ['2026-08-31 17:00', '2026-09-07 17:00']],
    // Still the day before in UTC.
    ['just after midnight', '2026-06-09T22:15:00.000Z', ['2026-06-10 00:15', '2026-06-17 00:15']],
  ])('keeps the day and the hour in Warsaw across %s', (_what, startDate, expected) => {
    expect(seriesFrom(startDate, expected.length).map(inWarsaw)).toEqual(expected);
  });

  it('starts exactly at the given moment and moves the UTC hour when the clocks change', () => {
    expect(seriesFrom('2026-10-19T15:00:00.000Z', 2)).toEqual([
      '2026-10-19T15:00:00.000Z',
      '2026-10-26T16:00:00.000Z',
    ]);
  });

  it('holds for a year-long series from every day of a year', () => {
    const HOUR = 60 * 60 * 1000;
    // Summer time, written out: the last Sunday of March to the last Sunday of October,
    // from the middle of the hour that is skipped or repeated.
    const lastSunday = (year: number, month: number) => {
      const end = new Date(Date.UTC(year, month + 1, 0, 2, 30));
      return end.getTime() - end.getUTCDay() * 24 * HOUR;
    };
    const warsawToUtc = (wall: number) => {
      const year = new Date(wall).getUTCFullYear();
      const isSummer = wall > lastSunday(year, 2) && wall < lastSunday(year, 9);
      return wall - (isSummer ? 2 : 1) * HOUR;
    };

    const wrong: string[] = [];
    for (let day = 0; day < 365; day++) {
      // 01:30 is close enough to the change to need the offset looked up twice.
      for (const hour of [0.25, 1.5, 17]) {
        const at = (week: number) =>
          warsawToUtc(Date.UTC(2026, 0, 1 + day + 7 * week) + hour * HOUR);
        const series = seriesFrom(new Date(at(0)).toISOString(), 52);
        series.forEach((iso, week) => {
          if (Date.parse(iso) !== at(week)) wrong.push(`${series[0]} week ${week}: ${iso}`);
        });
      }
    }
    // Three are enough to read; a diff of thousands would not be.
    expect(wrong.slice(0, 3)).toEqual([]);
  });
});

describe('generateRecurringDates without a first lesson', () => {
  afterEach(() => jest.useRealTimers());

  it.each([
    ['a later day of the week', '2026-10-21T10:00:00.000Z', 4, '2026-10-22 10:00'],
    ['an earlier day of the week', '2026-10-21T10:00:00.000Z', 1, '2026-10-26 10:00'],
    // Never today, also when the hour is still ahead.
    ['the same day of the week', '2026-10-21T06:00:00.000Z', 3, '2026-10-28 10:00'],
    ['Sunday, the day the clocks change', '2026-10-24T21:30:00.000Z', 0, '2026-10-25 10:00'],
    // 00:30 on Thursday in Warsaw, still Wednesday in UTC.
    ['after midnight in Warsaw', '2026-10-21T22:30:00.000Z', 4, '2026-10-29 10:00'],
    ['a day in the next year', '2026-12-30T11:00:00.000Z', 5, '2027-01-01 10:00'],
  ])('starts on the next occurrence: %s', (_what, now, dayOfWeek, expected) => {
    jest.useFakeTimers({ now: new Date(now) });
    const [first] = generateRecurringDates({ dayOfWeek, time: '10:00', weeks: 1 });
    expect(inWarsaw(first)).toBe(expected);
  });
});

describe('formatPreviewDate', () => {
  it('returns a human-readable date string', () => {
    const iso = '2026-04-07T15:00:00.000Z';
    const formatted = formatPreviewDate(iso);

    // Should include day, month, and time parts
    expect(typeof formatted).toBe('string');
    expect(formatted.length).toBeGreaterThan(5);
  });
});
