import { practiceStreak } from '@/components/users/student-detail/practice/student-detail-stats.helpers';
import { bucketPracticeByDay } from '@/lib/services/student-health.helpers';
import { studioDay } from '@/lib/utils/studio-day';

import { countdownParts, greetingKeyFor, weekStrip } from './student-home.helpers';

describe('countdownParts', () => {
  const now = new Date(2026, 11, 6, 18, 0, 0);

  it('splits days, hours and minutes', () => {
    const lesson = new Date(2026, 11, 9, 16, 30, 0).toISOString();
    expect(countdownParts(lesson, now)).toEqual({ days: 2, hours: 22, minutes: 30 });
  });

  it('stays under a day with hours and minutes only', () => {
    const lesson = new Date(2026, 11, 6, 20, 14, 0).toISOString();
    expect(countdownParts(lesson, now)).toEqual({ days: 0, hours: 2, minutes: 14 });
  });

  it('never goes negative once the lesson has started', () => {
    const lesson = new Date(2026, 11, 6, 17, 0, 0).toISOString();
    expect(countdownParts(lesson, now)).toEqual({ days: 0, hours: 0, minutes: 0 });
  });
});

describe('greetingKeyFor', () => {
  it.each([
    [3, 'greetingStillHere'],
    [9, 'greetingMorning'],
    [14, 'greetingAfternoon'],
    [18, 'greetingEvening'],
    [23, 'greetingLateNight'],
  ])('at %i:00 uses %s', (hour, key) => {
    expect(greetingKeyFor(new Date(2026, 11, 6, hour, 0, 0))).toBe(key);
  });
});

/*
 * The week strip, "today" and the streak, on the studio's clock. Times are
 * written as instants (UTC); Warsaw is one hour ahead in winter and two in summer.
 */
const HOUR = 3_600_000;
const session = (createdAt: string, durationMinutes = 20) => ({ createdAt, durationMinutes });

/** The strip a student with these sessions sees at `now`. */
const stripAt = (now: string, sessions: ReturnType<typeof session>[] = []) =>
  weekStrip(bucketPracticeByDay(sessions, 14, new Date(now)), new Date(now));
const today = (strip: ReturnType<typeof weekStrip>) => strip.filter((day) => day.isToday);

describe('weekStrip', () => {
  it('runs Monday to Sunday and rings today, at every hour of the weeks around a clock change', () => {
    for (const from of ['2026-10-17T00:30:00Z', '2027-03-20T00:30:00Z']) {
      for (let hour = 0; hour < 17 * 24; hour++) {
        const now = new Date(Date.parse(from) + hour * HOUR);
        const strip = stripAt(now.toISOString());
        const days = today(strip).map((day) => day.date);
        expect({ now, days }).toEqual({ now, days: [studioDay(now)] });
        expect(strip.map((day) => new Date(`${day.date}T12:00:00Z`).getUTCDay())).toEqual([
          1, 2, 3, 4, 5, 6, 0,
        ]);
      }
    }
  });

  it('shows the whole week over the New Year', () => {
    const week = ['28', '29', '30', '31'].map((d) => `2026-12-${d}`);
    const dates = [...week, '2027-01-01', '2027-01-02', '2027-01-03'];
    const before = stripAt('2026-12-31T22:59:00Z'); // 23:59
    const after = stripAt('2026-12-31T23:00:00Z'); // 00:00
    expect(before.map((day) => day.date)).toEqual(dates);
    expect(after.map((day) => day.date)).toEqual(dates);
    expect(today(before)[0].date).toBe('2026-12-31');
    expect(today(after)[0].date).toBe('2027-01-01');
  });

  it('counts practice at 00:30 for the day that has just begun', () => {
    const strip = stripAt('2026-12-24T09:00:00Z', [session('2026-12-23T23:30:00Z', 25)]);
    expect(today(strip)).toEqual([{ date: '2026-12-24', minutes: 25, isToday: true }]);
  });

  it("starts a new day at midnight: yesterday's minutes are not today's", () => {
    const strip = stripAt('2026-12-23T23:30:00Z', [session('2026-12-23T19:00:00Z', 45)]);
    expect(today(strip)).toEqual([{ date: '2026-12-24', minutes: 0, isToday: true }]);
    expect(strip.find((day) => day.date === '2026-12-23')?.minutes).toBe(45);
  });

  it('starts a new week at midnight on Monday', () => {
    const strip = stripAt('2026-12-27T23:30:00Z', [session('2026-12-27T17:00:00Z', 30)]);
    expect(strip[0]).toEqual({ date: '2026-12-28', minutes: 0, isToday: true });
    expect(strip.every((day) => day.minutes === 0)).toBe(true);
  });
});

describe('bucketPracticeByDay', () => {
  it('loses no session of the last days, whatever the hour it was logged at', () => {
    const now = new Date('2026-10-27T11:00:00Z');
    const hourly = Array.from({ length: 5 * 24 }, (_, h) =>
      session(new Date(now.getTime() - h * HOUR).toISOString(), 1)
    );
    const days = bucketPracticeByDay(hourly, 14, now);
    expect(days.reduce((sum, day) => sum + day.minutes, 0)).toBe(120);
    // The day the clocks go back has 25 hours.
    expect(days.find((day) => day.date === '2026-10-25')?.minutes).toBe(25);
  });
});

describe('practiceStreak', () => {
  it('is the same at every hour of the day, also in the weeks after a clock change', () => {
    for (const from of ['2026-10-20T00:15:00Z', '2027-03-20T00:15:00Z']) {
      for (let hour = 0; hour < 20 * 24; hour++) {
        const at = new Date(Date.parse(from) + hour * HOUR);
        const everyDay = bucketPracticeByDay([], 60, at).map((day) => ({ ...day, minutes: 10 }));
        expect({ at, streak: practiceStreak(everyDay, at) }).toEqual({ at, streak: 60 });
      }
    }
  });

  it('counts a late evening and the next night as two days', () => {
    const streakAt = (now: string, practisedAt: string[]) =>
      practiceStreak(
        bucketPracticeByDay(
          practisedAt.map((at) => session(at)),
          14,
          new Date(now)
        ),
        new Date(now)
      );
    // 23:50 on Tuesday and 00:20 on Thursday, read on Thursday morning: nothing on Wednesday.
    expect(streakAt('2026-12-24T08:00:00Z', ['2026-12-22T22:50:00Z', '2026-12-23T23:20:00Z'])).toBe(
      1
    );
    // 23:50 on Tuesday and 00:20 on Wednesday.
    expect(streakAt('2026-12-23T08:00:00Z', ['2026-12-22T22:50:00Z', '2026-12-22T23:20:00Z'])).toBe(
      2
    );
  });
});
