/**
 * Streak, attendance and week-over-week on the student card and the student's
 * own dashboard. Days are the studio's (Warsaw), times are written in UTC.
 */
import type { StudentRecentLesson } from '@/lib/services/student-detail-queries';
import { bucketPracticeByDay } from '@/lib/services/student-health.helpers';

import { attendancePct, practiceStreak, weekOverWeek } from './student-detail-stats.helpers';

const DAY = 86_400_000;

/** The streak at `now` of a student who practised at these instants. */
const streakAt = (now: string, practisedAt: string[]) => {
  const at = new Date(now);
  const sessions = practisedAt.map((createdAt) => ({ createdAt, durationMinutes: 10 }));
  return practiceStreak(bucketPracticeByDay(sessions, 120, at), at);
};

describe('practiceStreak', () => {
  const now = '2026-12-24T18:00:00Z';

  it.each([
    ['nothing logged', [], 0],
    ['today only', ['2026-12-24T10:00:00Z'], 1],
    ['yesterday, not yet today', ['2026-12-23T10:00:00Z'], 1],
    ['the day before yesterday: the streak is over', ['2026-12-22T10:00:00Z'], 0],
    ['twice today counts once', ['2026-12-24T10:00:00Z', '2026-12-24T16:00:00Z'], 1],
    [
      'three days in a row',
      ['2026-12-22', '2026-12-23', '2026-12-24'].map((d) => `${d}T10:00:00Z`),
      3,
    ],
    [
      'a day off starts it again',
      ['2026-12-21', '2026-12-23', '2026-12-24'].map((d) => `${d}T10:00:00Z`),
      2,
    ],
  ])('%s', (_what, practisedAt, streak) => {
    expect(streakAt(now, practisedAt)).toBe(streak);
  });

  it('goes over the New Year and the leap day', () => {
    const daily = (from: string, n: number) =>
      Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * DAY).toISOString());
    expect(streakAt('2027-01-02T18:00:00Z', daily('2026-12-28T16:00:00Z', 6))).toBe(6);
    expect(streakAt('2028-03-02T18:00:00Z', daily('2028-02-27T16:00:00Z', 5))).toBe(5);
  });
});

describe('weekOverWeek', () => {
  const days = (...minutes: number[]) =>
    minutes.map((m, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, minutes: m }));
  const week = (each: number) => Array<number>(7).fill(each);

  it.each([
    ['up', days(...week(10), ...week(15)), { thisWeek: 105, deltaPct: 50 }],
    ['down', days(...week(20), ...week(10)), { thisWeek: 70, deltaPct: -50 }],
    ['stopped', days(...week(20), ...week(0)), { thisWeek: 0, deltaPct: -100 }],
    ['the same', days(...week(20), ...week(20)), { thisWeek: 140, deltaPct: 0 }],
    [
      'nothing the week before: no percentage',
      days(...week(0), ...week(5)),
      { thisWeek: 35, deltaPct: null },
    ],
    ['no history', [], { thisWeek: 0, deltaPct: null }],
  ])('%s', (_what, history, expected) => {
    expect(weekOverWeek(history)).toEqual(expected);
  });

  it('takes the last 14 days of a longer history, in any order', () => {
    const history = days(...week(500), ...week(10), ...week(20));
    expect(weekOverWeek([...history].reverse())).toEqual({ thisWeek: 140, deltaPct: 100 });
  });
});

describe('attendancePct', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const lesson = (scheduledAt: string, status: string) =>
    ({ scheduledAt, status }) as StudentRecentLesson;

  it('is not known before the first lesson', () => {
    expect(attendancePct([], now)).toBeNull();
    expect(attendancePct([lesson('2026-12-25T12:00:00Z', 'SCHEDULED')], now)).toBeNull();
  });

  it('counts completed lessons among the past ones, in any letter case', () => {
    const lessons = [
      lesson('2026-12-01T12:00:00Z', 'COMPLETED'),
      lesson('2026-12-08T12:00:00Z', 'completed'),
      lesson('2026-12-15T12:00:00Z', 'CANCELLED'),
      lesson('2026-12-29T12:00:00Z', 'SCHEDULED'),
    ];
    expect(attendancePct(lessons, now)).toBe(67);
  });
});
