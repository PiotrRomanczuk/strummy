import { countDigest, groupByDay, groupKeyFor } from './notifications.groups.helpers';

// Wed 2026-12-09 12:00 in Warsaw (UTC+1). The week started on Mon 2026-12-07.
const NOW = new Date('2026-12-09T11:00:00Z');

describe('groupKeyFor', () => {
  it('puts the same calendar day in "today", even early in the morning', () => {
    expect(groupKeyFor('2026-12-09T08:00:00Z', NOW)).toBe('today');
    expect(groupKeyFor('2026-12-08T23:30:00Z', NOW)).toBe('today'); // 00:30 Warsaw
  });

  it('breaks at Warsaw midnight, not at UTC midnight', () => {
    expect(groupKeyFor('2026-12-08T22:59:00Z', NOW)).toBe('week'); // 23:59 Tue Warsaw
    expect(groupKeyFor('2026-12-08T23:00:00Z', NOW)).toBe('today'); // 00:00 Wed Warsaw
  });

  it('counts the week from Monday', () => {
    expect(groupKeyFor('2026-12-07T00:30:00Z', NOW)).toBe('week'); // Monday
  });

  it('treats Sunday evening as the previous week', () => {
    expect(groupKeyFor('2026-12-06T20:00:00Z', NOW)).toBe('older');
  });

  it('on a Monday only today is current; yesterday (Sunday) is older', () => {
    const monday = new Date('2026-12-07T09:00:00Z');
    expect(groupKeyFor('2026-12-07T07:00:00Z', monday)).toBe('today');
    expect(groupKeyFor('2026-12-06T12:00:00Z', monday)).toBe('older');
  });

  it('on a Sunday the whole week back to Monday is "week"', () => {
    const sunday = new Date('2026-12-13T09:00:00Z');
    expect(groupKeyFor('2026-12-07T12:00:00Z', sunday)).toBe('week');
    expect(groupKeyFor('2026-12-06T12:00:00Z', sunday)).toBe('older');
  });

  it('keeps a month boundary right', () => {
    const now = new Date('2026-12-02T10:00:00Z'); // Wednesday
    expect(groupKeyFor('2026-11-30T10:00:00Z', now)).toBe('week'); // Monday
    expect(groupKeyFor('2026-11-29T10:00:00Z', now)).toBe('older');
  });

  it('treats an unreadable date as older and a future date as today', () => {
    expect(groupKeyFor('not a date', NOW)).toBe('older');
    expect(groupKeyFor('2026-12-10T10:00:00Z', NOW)).toBe('today');
  });
});

describe('groupByDay', () => {
  const rows = [
    { id: 'a', created_at: '2026-12-09T10:00:00Z' },
    { id: 'b', created_at: '2026-12-08T10:00:00Z' },
    { id: 'c', created_at: '2026-11-01T10:00:00Z' },
  ];

  it('returns the non-empty groups in display order, keeping row order', () => {
    const groups = groupByDay(rows, NOW);
    expect(groups.map((g) => [g.key, g.items.map((r) => r.id)])).toEqual([
      ['today', ['a']],
      ['week', ['b']],
      ['older', ['c']],
    ]);
  });

  it('omits empty groups', () => {
    expect(groupByDay([rows[2]], NOW).map((g) => g.key)).toEqual(['older']);
    expect(groupByDay([], NOW)).toEqual([]);
  });
});

describe('countDigest', () => {
  it('counts today and this calendar week (today included)', () => {
    const rows = [
      { created_at: '2026-12-09T10:00:00Z' },
      { created_at: '2026-12-09T09:00:00Z' },
      { created_at: '2026-12-08T10:00:00Z' },
      { created_at: '2026-12-01T10:00:00Z' },
    ];
    expect(countDigest(rows, NOW)).toEqual({ today: 2, week: 3 });
  });
});
