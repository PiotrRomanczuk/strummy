import { formatLessonDate, formatNoteDate, formatPracticeWeekday } from './parent-dashboard.shared';

/** Collapse the narrow no-break space newer ICU versions put before AM/PM. */
const plain = (value: string) => value.replace(/\s/g, ' ');

describe('formatLessonDate — Warsaw time, not UTC', () => {
  it.each([
    // [label, ISO instant, day, Polish month, hour:minute in Warsaw]
    ['just before the spring switch', '2026-03-29T00:59:00Z', '29', 'MAR', /^0?1:59$/],
    ['the minute clocks jump forward', '2026-03-29T01:00:00Z', '29', 'MAR', /^0?3:00$/],
    ['summer time on the autumn switch day', '2026-10-25T00:30:00Z', '25', 'PAŹ', /^0?2:30$/],
    ['winter time right after the autumn switch', '2026-10-25T01:30:00Z', '25', 'PAŹ', /^0?2:30$/],
  ])('%s', (_label, iso, day, month, time) => {
    const result = formatLessonDate(iso, 'pl');
    expect(result.day).toBe(day);
    expect(result.mo).toBe(month);
    expect(result.time).toMatch(time);
  });

  it('shows the next Warsaw day for a lesson that is still the previous day in UTC', () => {
    const result = formatLessonDate('2026-03-28T23:30:00Z', 'pl');
    expect(result.day).toBe('29');
    expect(result.weekday).toBe('niedz.');
  });

  it('shows Warsaw midnight as the start of the new day', () => {
    // 22:00 UTC on 30 June is 00:00 on 1 July in Warsaw (CEST).
    const result = formatLessonDate('2026-06-30T22:00:00Z', 'pl');
    expect(result.day).toBe('01');
    expect(result.mo).toBe('LIP');
    expect(result.time).toMatch(/^(0|00):00$/);
  });

  it('rolls over the year end', () => {
    const result = formatLessonDate('2026-12-31T23:30:00Z', 'pl');
    expect(result).toMatchObject({ mo: 'STY', day: '01', weekday: 'pt.' });
  });

  it('rolls over into the leap day and out of it', () => {
    expect(formatLessonDate('2028-02-28T23:30:00Z', 'pl').day).toBe('29');
    expect(formatLessonDate('2028-02-29T23:30:00Z', 'pl')).toMatchObject({ mo: 'MAR', day: '01' });
  });

  it('writes English months, weekdays and a 12-hour clock for an English locale', () => {
    const result = formatLessonDate('2026-12-31T23:30:00Z', 'en');
    expect(result.mo).toBe('JAN');
    expect(result.weekday).toBe('Fri');
    expect(plain(result.time)).toBe('12:30 AM');
  });

  it.each(['pl', 'pl-PL', 'pl_PL'])('treats locale %s as Polish', (locale) => {
    expect(formatLessonDate('2026-12-31T23:30:00Z', locale).mo).toBe('STY');
  });

  it.each(['', 'de', 'fr-FR', 'xx'])('falls back to English for locale %j', (locale) => {
    expect(formatLessonDate('2026-12-31T23:30:00Z', locale).mo).toBe('JAN');
  });

  it('gives the same answer wherever the server runs (no dependence on the process time zone)', () => {
    const first = formatLessonDate('2026-03-29T00:59:00Z', 'pl');
    const original = process.env.TZ;
    process.env.TZ = 'Pacific/Auckland';
    try {
      expect(formatLessonDate('2026-03-29T00:59:00Z', 'pl')).toEqual(first);
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  it('does not throw for an invalid date; it shows the engine text instead of a time', () => {
    expect(() => formatLessonDate('not a date', 'pl')).not.toThrow();
    expect(formatLessonDate('', 'pl').time).toMatch(/invalid/i);
  });
});

describe('formatPracticeWeekday — a UTC calendar day key', () => {
  it.each([
    ['2026-03-29', 'niedz.', 'Sun'],
    ['2026-10-25', 'niedz.', 'Sun'],
    ['2026-12-31', 'czw.', 'Thu'],
    ['2027-01-01', 'pt.', 'Fri'],
    ['2028-02-29', 'wt.', 'Tue'],
  ])('%s is %s / %s', (key, pl, en) => {
    expect(formatPracticeWeekday(key, 'pl')).toBe(pl);
    expect(formatPracticeWeekday(key, 'en')).toBe(en);
  });

  it('does not shift the day on the DST switch days (noon UTC is the same day in every zone)', () => {
    expect(formatPracticeWeekday('2026-03-29', 'en')).toBe('Sun');
    expect(formatPracticeWeekday('2026-10-25', 'en')).toBe('Sun');
  });

  it.each(['', 'de', 'xx'])('falls back to English for locale %j', (locale) => {
    expect(formatPracticeWeekday('2026-12-31', locale)).toBe('Thu');
  });

  it.each(['', 'nope', '2026-13-01', '2026-02-30'])('does not throw for the bad key %j', (key) => {
    expect(() => formatPracticeWeekday(key, 'pl')).not.toThrow();
  });
});

describe('formatNoteDate — Warsaw calendar day with the year', () => {
  it.each([
    ['2026-12-31T23:30:00Z', 'pl', '1 sty 2027'],
    ['2028-02-29T12:00:00Z', 'pl', '29 lut 2028'],
    ['2026-03-28T23:30:00Z', 'pl', '29 mar 2026'],
  ])('%s in %s is %s', (iso, locale, expected) => {
    expect(formatNoteDate(iso, locale)).toBe(expected);
  });

  it('uses the English order and spelling for an English locale', () => {
    expect(formatNoteDate('2026-12-31T23:30:00Z', 'en')).toBe('Jan 1, 2027');
  });

  it('does not throw for an invalid date', () => {
    expect(() => formatNoteDate('not a date', 'en')).not.toThrow();
    expect(formatNoteDate('', 'pl')).toMatch(/invalid/i);
  });
});
