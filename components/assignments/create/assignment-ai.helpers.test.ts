import { lowestLevel, timeUntilDue } from './assignment-ai.helpers';

describe('lowestLevel', () => {
  it('picks the lowest known level among the students', () => {
    expect(lowestLevel(['advanced', 'novice', 'intermediate'])).toBe('novice');
  });

  it('ignores students without a level, and gives none when nobody has one', () => {
    expect(lowestLevel([null, 'intermediate', undefined])).toBe('intermediate');
    expect(lowestLevel([null, 'unknown'])).toBeUndefined();
    expect(lowestLevel([])).toBeUndefined();
  });
});

describe('timeUntilDue', () => {
  const now = new Date('2026-12-09T10:00:00');

  it('counts whole days to the end of the due date', () => {
    expect(timeUntilDue('2026-12-14', now)).toBe('5 days');
  });

  it('says one day for today or a past date', () => {
    expect(timeUntilDue('2026-12-09', now)).toBe('1 day');
    expect(timeUntilDue('2026-12-01', now)).toBe('1 day');
  });

  it('gives nothing without a valid date', () => {
    expect(timeUntilDue('', now)).toBeUndefined();
    expect(timeUntilDue('not-a-date', now)).toBeUndefined();
  });

  it('defaults to the current time', () => {
    expect(timeUntilDue('2999-01-01')).toMatch(/days$/);
  });
});
