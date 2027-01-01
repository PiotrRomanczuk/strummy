import {
  bucketFor,
  dayCell,
  groupByWeek,
  isOverdue,
  weekRangeLabel,
  weekStart,
} from './lessons-list-groups.helpers';

// Wednesday 9 December 2026, local time (the helpers work on the local clock).
const NOW = new Date(2026, 11, 9, 12, 0);
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).toISOString();

describe('weekStart', () => {
  it('is the Monday 00:00 of the week', () => {
    expect(weekStart(NOW)).toEqual(new Date(2026, 11, 7));
  });

  it('treats Sunday as the last day of its week, not the first of the next', () => {
    expect(weekStart(new Date(2026, 11, 13, 23, 59))).toEqual(new Date(2026, 11, 7));
  });
});

describe('bucketFor', () => {
  it('splits earlier / this week / upcoming at the Monday boundaries', () => {
    expect(bucketFor(at(2026, 11, 6, 23), NOW)).toBe('earlier');
    expect(bucketFor(at(2026, 11, 7, 0), NOW)).toBe('thisWeek');
    expect(bucketFor(at(2026, 11, 13, 23), NOW)).toBe('thisWeek');
    expect(bucketFor(at(2026, 11, 14, 0), NOW)).toBe('upcoming');
  });
});

describe('groupByWeek', () => {
  it('cuts consecutive runs and keeps the given order', () => {
    const items = [
      { id: 'a', scheduledAt: at(2026, 11, 20) },
      { id: 'b', scheduledAt: at(2026, 11, 9) },
      { id: 'c', scheduledAt: at(2026, 11, 8) },
      { id: 'd', scheduledAt: at(2026, 11, 1) },
    ];
    const groups = groupByWeek(items, NOW);
    expect(groups.map((g) => [g.bucket, g.items.map((i) => i.id)])).toEqual([
      ['upcoming', ['a']],
      ['thisWeek', ['b', 'c']],
      ['earlier', ['d']],
    ]);
  });

  it('returns nothing for an empty list', () => {
    expect(groupByWeek([], NOW)).toEqual([]);
  });
});

describe('weekRangeLabel', () => {
  it('writes the Monday to Sunday range in Polish', () => {
    expect(weekRangeLabel(NOW, 'pl')).toBe('7–13 grudnia');
  });
});

describe('dayCell', () => {
  it('gives day, weekday and flags today', () => {
    const cell = dayCell(at(2026, 11, 9, 17), NOW, 'pl');
    expect(cell).toEqual({ day: '9 gru', weekday: 'śr', isToday: true });
    expect(dayCell(at(2026, 11, 8, 17), NOW, 'pl').isToday).toBe(false);
  });
});

describe('isOverdue', () => {
  it('is a scheduled lesson whose time has passed, in either letter case', () => {
    expect(isOverdue('scheduled', at(2026, 11, 8), NOW)).toBe(true);
    expect(isOverdue('SCHEDULED', at(2026, 11, 8), NOW)).toBe(true);
  });

  it('is not a future, completed or cancelled lesson', () => {
    expect(isOverdue('scheduled', at(2026, 11, 10), NOW)).toBe(false);
    expect(isOverdue('completed', at(2026, 11, 8), NOW)).toBe(false);
    expect(isOverdue('cancelled', at(2026, 11, 8), NOW)).toBe(false);
  });
});
