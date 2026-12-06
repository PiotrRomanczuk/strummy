/**
 * Billing calendar days are Warsaw days, whatever the server's time zone is.
 * A wrong day here moves a payment due date, so the edges are pinned: the
 * evening hours that are already "tomorrow" in Warsaw, month/year/leap ends
 * and the two DST changes.
 */
import { addDays, dueOnFor, formatBillingDay, warsawToday } from '../billing-dates';

describe('warsawToday', () => {
  it('is already the next day in Warsaw late in the evening UTC (winter, UTC+1)', () => {
    expect(warsawToday(new Date('2026-12-05T22:59:59Z'))).toBe('2026-12-05');
    expect(warsawToday(new Date('2026-12-05T23:00:00Z'))).toBe('2026-12-06');
  });

  it('uses UTC+2 in summer', () => {
    expect(warsawToday(new Date('2026-07-15T21:59:59Z'))).toBe('2026-07-15');
    expect(warsawToday(new Date('2026-07-15T22:00:00Z'))).toBe('2026-07-16');
  });

  it('rolls over the new year in Warsaw time', () => {
    expect(warsawToday(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01');
  });

  it('follows the clock change on both DST days', () => {
    // 2026-03-29 02:00 -> 03:00 and 2026-10-25 03:00 -> 02:00
    expect(warsawToday(new Date('2026-03-28T23:30:00Z'))).toBe('2026-03-29');
    expect(warsawToday(new Date('2026-03-29T21:59:00Z'))).toBe('2026-03-29');
    expect(warsawToday(new Date('2026-03-29T22:00:00Z'))).toBe('2026-03-30');
    expect(warsawToday(new Date('2026-10-24T22:00:00Z'))).toBe('2026-10-25');
    expect(warsawToday(new Date('2026-10-25T22:59:00Z'))).toBe('2026-10-25');
    expect(warsawToday(new Date('2026-10-25T23:00:00Z'))).toBe('2026-10-26');
  });
});

describe('addDays', () => {
  it.each([
    ['2026-11-21', 0, '2026-11-21'],
    ['2026-11-21', 7, '2026-11-28'],
    ['2026-11-30', 1, '2026-12-01'],
    ['2026-12-25', 14, '2027-01-08'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-02-28', 1, '2027-03-01'],
    ['2026-03-20', 14, '2026-04-03'],
    ['2026-12-01', -1, '2026-11-30'],
  ])('%s + %i days = %s', (start, days, expected) => {
    expect(addDays(start, days)).toBe(expected);
  });

  it('is not shifted by a DST change inside the span', () => {
    expect(addDays('2026-03-25', 7)).toBe('2026-04-01');
    expect(addDays('2026-10-20', 10)).toBe('2026-10-30');
  });
});

describe('dueOnFor', () => {
  it('counts the payment term from the Warsaw day of the sale', () => {
    // 23:30 UTC on 5 Dec is 00:30 on 6 Dec in Warsaw
    expect(dueOnFor(new Date('2026-12-05T23:30:00Z'), 7)).toBe('2026-12-13');
    expect(dueOnFor(new Date('2026-12-05T12:00:00Z'), 7)).toBe('2026-12-12');
  });

  it('a zero-day term is due the same Warsaw day', () => {
    expect(dueOnFor(new Date('2026-12-05T23:30:00Z'), 0)).toBe('2026-12-06');
  });

  it('crosses a year end', () => {
    expect(dueOnFor(new Date('2026-12-28T10:00:00Z'), 14)).toBe('2027-01-11');
  });
});

describe('formatBillingDay', () => {
  it('shows the same calendar day whatever time zone the process runs in', () => {
    expect(formatBillingDay('2026-11-21', 'pl-PL')).toBe('21.11.2026');
    expect(formatBillingDay('2026-01-01', 'en-GB')).toBe('01/01/2026');
  });
});
