import { eventDurationMinutes, formatEventTime, isGuitarLesson } from './calendar-utils';

const calendly = 'Event Name: Lekcja\n\nPowered by Calendly.com\n';

describe('eventDurationMinutes: length boundaries', () => {
  it.each([
    ['exactly the minimum (15 min)', '2026-06-01T10:00:00Z', '2026-06-01T10:15:00Z', 15],
    ['exactly the maximum (180 min)', '2026-06-01T10:00:00Z', '2026-06-01T13:00:00Z', 180],
    ['one minute below the minimum', '2026-06-01T10:00:00Z', '2026-06-01T10:14:00Z', null],
    ['one minute above the maximum', '2026-06-01T10:00:00Z', '2026-06-01T13:01:00Z', null],
    ['14 min 29 s rounds down to 14', '2026-06-01T10:00:00Z', '2026-06-01T10:14:29Z', null],
    ['14 min 30 s rounds up to 15', '2026-06-01T10:00:00Z', '2026-06-01T10:14:30Z', 15],
    ['180 min 29 s rounds down to 180', '2026-06-01T10:00:00Z', '2026-06-01T13:00:29Z', 180],
    ['zero length', '2026-06-01T10:00:00Z', '2026-06-01T10:00:00Z', null],
    ['end before start', '2026-06-01T11:00:00Z', '2026-06-01T10:00:00Z', null],
    ['longer than 24 h', '2026-06-01T10:00:00Z', '2026-06-02T10:01:00Z', null],
  ])('%s', (_label, start, end, expected) => {
    expect(eventDurationMinutes(start, end)).toBe(expected);
  });
});

describe('eventDurationMinutes: missing and malformed input', () => {
  it.each<[string, string | null | undefined, string | null | undefined]>([
    ['start undefined', undefined, '2026-06-01T10:00:00Z'],
    ['end undefined', '2026-06-01T10:00:00Z', undefined],
    ['both null', null, null],
    ['empty start', '', '2026-06-01T10:00:00Z'],
    ['empty end', '2026-06-01T10:00:00Z', ''],
    ['invalid start text', 'not a date', '2026-06-01T10:00:00Z'],
    ['invalid end text', '2026-06-01T10:00:00Z', 'tomorrow-ish'],
    ['10 000 characters of text', 'x'.repeat(10_000), '2026-06-01T10:00:00Z'],
    ['emoji instead of a date', '📅', '🕙'],
    ['a day with no time (all-day event, 24 h)', '2026-06-01', '2026-06-02'],
  ])('%s gives null', (_label, start, end) => {
    expect(eventDurationMinutes(start, end)).toBeNull();
  });
});

describe('eventDurationMinutes: calendar edges (the answer does not depend on the machine time zone)', () => {
  it.each([
    [
      'spring DST gap in Warsaw (01:30+01:00 to 03:30+02:00)',
      '2026-03-29T01:30:00+01:00',
      '2026-03-29T03:30:00+02:00',
      60,
    ],
    [
      'autumn DST overlap in Warsaw (02:30+02:00 to 02:30+01:00)',
      '2026-10-25T02:30:00+02:00',
      '2026-10-25T02:30:00+01:00',
      60,
    ],
    ['across midnight in Warsaw', '2026-06-01T23:30:00+02:00', '2026-06-02T00:30:00+02:00', 60],
    ['across the year end', '2026-12-31T23:30:00+01:00', '2027-01-01T00:30:00+01:00', 60],
    ['on a leap day', '2028-02-29T23:30:00Z', '2028-03-01T00:30:00Z', 60],
    ['Z start with an offset end', '2026-06-01T08:00:00Z', '2026-06-01T11:00:00+02:00', 60],
    ['start far in the past', '1970-01-01T00:00:00Z', '1970-01-01T01:00:00Z', 60],
    ['start far in the future', '2999-12-31T10:00:00Z', '2999-12-31T11:00:00Z', 60],
    [
      'no zone given (same wall time both sides, a non-DST day)',
      '2026-06-01T10:00:00',
      '2026-06-01T11:00:00',
      60,
    ],
  ])('%s', (_label, start, end, expected) => {
    expect(eventDurationMinutes(start, end)).toBe(expected);
  });
});

describe('isGuitarLesson: empty and odd input', () => {
  it.each<[string, { summary?: string | null; description?: string | null }]>([
    ['empty object', {}],
    ['null description', { summary: 'Ada', description: null }],
    ['empty description', { summary: 'Ada', description: '' }],
    ['whitespace description', { summary: 'Ada', description: '   \n' }],
    [
      'the marker in another letter case',
      { summary: 'Ada', description: 'powered by calendly.com' },
    ],
    ['the marker without the dot', { summary: 'Ada', description: 'Powered by Calendly' }],
  ])('%s is not a guitar lesson', (_label, event) => {
    expect(isGuitarLesson(event)).toBe(false);
  });

  it.each([
    ['no title at all', undefined],
    ['null title', null],
    ['empty title', ''],
    ['whitespace-only title', '   '],
    ['Polish letters', 'Ąęś Łukasz i nauczyciel'],
    ['emoji', '🎸 Ada i nauczyciel'],
    ['a 10 000 character title', 'A'.repeat(10_000)],
    ['a word that merely starts with "ang"', 'Anglia Student'],
    ['a word that merely starts with "english"', 'Englishman Student'],
  ])('accepts a Calendly booking with %s', (_label, summary) => {
    expect(isGuitarLesson({ summary, description: calendly })).toBe(true);
  });

  it.each(['Ang', 'ang.', 'Ang - Ada', '\nAngielski Ada', 'ENGLISH', 'English,Ada'])(
    'skips the other-subject title %j even with surrounding whitespace or punctuation',
    (summary) => {
      expect(isGuitarLesson({ summary, description: calendly })).toBe(false);
    }
  );

  it('does not change the object it is given', () => {
    const event = Object.freeze({ summary: 'Ada', description: calendly });
    expect(() => isGuitarLesson(event)).not.toThrow();
  });
});

describe('formatEventTime: shape only (the text itself depends on the locale and zone)', () => {
  it.each([
    ['empty start and end', {}, {}],
    ['start time but no end time', { dateTime: '2026-06-01T10:00:00Z' }, {}],
    ['end time but no start time', {}, { dateTime: '2026-06-01T10:00:00Z' }],
  ])('returns an empty string for %s', (_label, start, end) => {
    expect(formatEventTime(start, end)).toBe('');
  });

  it('shows an all-day event as a date without a time range', () => {
    const text = formatEventTime({ date: '2026-03-29' }, { date: '2026-03-30' });
    expect(text).not.toBe('');
    expect(text).not.toContain('•');
  });

  it('shows a timed event as "date • from - to"', () => {
    const text = formatEventTime(
      { dateTime: '2026-06-01T10:00:00Z' },
      { dateTime: '2026-06-01T11:00:00Z' }
    );
    expect(text).toContain('•');
    expect(text).toContain(' - ');
  });

  it('does not throw on an unparseable time', () => {
    expect(() =>
      formatEventTime({ dateTime: 'nonsense' }, { dateTime: 'also nonsense' })
    ).not.toThrow();
  });
});
