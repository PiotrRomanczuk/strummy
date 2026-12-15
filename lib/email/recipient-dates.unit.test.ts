import { formatLongDate, formatShortDate, formatTime, recipientLocale } from './recipient-dates';

// 15:50 UTC on a winter day = 16:50 in Warsaw (UTC+1).
const LESSON = new Date('2026-12-16T15:50:00Z');

describe('recipient dates (#3739)', () => {
  it('writes the time in Warsaw, 24-hour for Polish and 12-hour for English', () => {
    expect(formatTime(LESSON, 'pl')).toBe('16:50');
    expect(formatTime(LESSON, 'en')).toMatch(/^4:50\sPM$/);
  });

  it('uses Warsaw for the date too, so a late lesson is not moved to the next day', () => {
    const late = new Date('2026-07-01T22:30:00Z'); // 00:30 on 2 July in Warsaw (UTC+2)
    expect(formatLongDate(late, 'pl')).toBe('czwartek, 2 lipca 2026');
    expect(formatLongDate(late, 'en')).toBe('Thursday, July 2, 2026');
  });

  it('writes short dates in the recipient language', () => {
    expect(formatShortDate(LESSON, 'en')).toBe('Dec 16');
    expect(formatShortDate(LESSON, 'pl')).toBe('16 gru');
  });

  it('falls back to English for a missing or unknown locale', () => {
    expect(recipientLocale('pl')).toBe('pl');
    expect(recipientLocale(null)).toBe('en');
    expect(recipientLocale('de')).toBe('en');
  });
});
