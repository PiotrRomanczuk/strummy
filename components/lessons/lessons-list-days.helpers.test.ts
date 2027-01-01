import { dayHeading, groupByDay } from './lessons-list-days.helpers';

const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();

describe('groupByDay', () => {
  it('cuts consecutive runs on the same calendar day, keeping order', () => {
    const items = [
      { id: 'a', scheduledAt: at(8, 17) },
      { id: 'b', scheduledAt: at(8, 16) },
      { id: 'c', scheduledAt: at(7, 18) },
    ];
    expect(groupByDay(items).map((g) => g.items.map((i) => i.id))).toEqual([['a', 'b'], ['c']]);
  });

  it('keeps a day apart from the same day of another month', () => {
    const items = [
      { id: 'a', scheduledAt: new Date(2026, 11, 8, 9).toISOString() },
      { id: 'b', scheduledAt: new Date(2026, 10, 8, 9).toISOString() },
    ];
    expect(groupByDay(items)).toHaveLength(2);
  });
});

describe('dayHeading', () => {
  it('writes weekday and day in Polish', () => {
    expect(dayHeading(at(8, 12), 'pl')).toBe('wt 8 gru');
  });
});
