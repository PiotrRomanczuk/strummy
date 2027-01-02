import { isCalendarDate } from './StartDateSchema';

describe('isCalendarDate', () => {
  it.each(['2026-01-31', '2028-02-29', '1900-01-01', '2100-12-31'])('accepts %s', (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  it.each([
    '2026-13-01',
    '2026-00-10',
    '2026-02-29',
    '2026-04-31',
    '1899-12-31',
    '2101-01-01',
    '2026-1-1',
    '',
  ])('refuses %p', (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });
});
