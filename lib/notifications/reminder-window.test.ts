import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  catchUpWindow,
  DISPATCHER_CADENCE_HOURS,
  DISPATCHER_HOUR_UTC,
  LESSON_REMINDER_LEAD_HOURS,
  reminderWindow,
} from './reminder-window';

const HOUR_MS = 60 * 60 * 1000;

describe('reminderWindow', () => {
  const now = new Date('2026-10-11T06:00:00Z');

  it('starts one lead time ahead and spans one cron cadence', () => {
    const { start, end } = reminderWindow(now);
    expect(start.toISOString()).toBe('2026-10-12T06:00:00.000Z');
    expect(end.getTime() - start.getTime()).toBe(DISPATCHER_CADENCE_HOURS * HOUR_MS);
    expect(start.getTime() - now.getTime()).toBe(LESSON_REMINDER_LEAD_HOURS * HOUR_MS);
  });

  it('leaves no gap between consecutive runs', () => {
    const first = reminderWindow(now);
    const nextRun = new Date(now.getTime() + DISPATCHER_CADENCE_HOURS * HOUR_MS);
    const second = reminderWindow(nextRun);
    expect(second.start.getTime()).toBe(first.end.getTime());
  });

  it('covers a lesson at any hour of the day with a daily cron', () => {
    // The old fixed 23–25 h window only matched lessons at 05:00–07:00 UTC.
    const runs = [now, new Date(now.getTime() + 24 * HOUR_MS)].map((t) =>
      reminderWindow(t, 24, 24)
    );
    for (let hour = 0; hour < 24; hour++) {
      const lesson = new Date(`2026-10-13T${String(hour).padStart(2, '0')}:30:00Z`);
      const covered = runs.filter((w) => lesson >= w.start && lesson < w.end);
      expect(covered).toHaveLength(1);
    }
  });

  it.each(['06:00:00.000', '06:59:59.999', '07:00:00.000', '14:30:00.000', '23:59:59.999'])(
    'gives a run started at %s UTC the lessons of the 06:00 run of that day',
    (time) => {
      expect(reminderWindow(new Date(`2026-10-11T${time}Z`))).toEqual(reminderWindow(now));
    }
  );

  it('counts a run after midnight, before 06:00, to the day before', () => {
    expect(reminderWindow(new Date('2026-10-12T05:59:59.999Z'))).toEqual(reminderWindow(now));
    expect(reminderWindow(new Date('2026-10-12T06:00:00.000Z'))).not.toEqual(reminderWindow(now));
  });

  it.each([
    ['06:00', '06:59'],
    ['06:59', '06:00'],
    ['06:05', '06:50'],
    ['06:59', '07:01'],
    ['06:10', '14:00'],
  ])('puts every minute in exactly one window when daily runs start at %s and %s', (a, b) => {
    const windows = [
      reminderWindow(new Date(`2026-10-10T${b}:00Z`)),
      reminderWindow(new Date(`2026-10-11T${a}:00Z`)),
      reminderWindow(new Date(`2026-10-12T${b}:00Z`)),
      reminderWindow(new Date(`2026-10-13T${a}:00Z`)),
    ];
    const counts = new Set<number>();
    for (let minute = 0; minute < 2 * 24 * 60; minute++) {
      const lesson = new Date(Date.parse('2026-10-12T06:00:00Z') + minute * 60 * 1000);
      counts.add(windows.filter((w) => lesson >= w.start && lesson < w.end).length);
    }
    expect([...counts]).toEqual([1]);
  });

  it('is in step with the schedule Vercel starts the dispatcher on', () => {
    const file = readFileSync(join(process.cwd(), 'vercel.json'), 'utf8');
    const { crons } = JSON.parse(file) as { crons: { path: string; schedule: string }[] };
    const dispatcher = crons.find((cron) => cron.path === '/api/cron/dispatcher');
    expect(dispatcher?.schedule).toBe(`0 ${DISPATCHER_HOUR_UTC} * * *`);
    expect(DISPATCHER_CADENCE_HOURS).toBe(24);
  });

  it('shrinks to a one-hour window when the cron runs hourly', () => {
    const { start, end } = reminderWindow(now, 24, 1);
    expect(end.getTime() - start.getTime()).toBe(HOUR_MS);
  });
});

describe('catchUpWindow', () => {
  const now = new Date('2026-10-13T06:20:00Z');
  const regular = reminderWindow(now);

  it.each([
    ['the day before', '2026-10-12T06:55:00Z'],
    ['the day before, repeated at night', '2026-10-12T23:40:00Z'],
    ['earlier the same day', '2026-10-13T06:02:00Z'],
  ])('is the regular window when the last run was %s', (_when, lastRun) => {
    expect(catchUpWindow(now, new Date(lastRun))).toEqual(regular);
  });

  it('is the regular window when no earlier run is known', () => {
    expect(catchUpWindow(now, null)).toEqual(regular);
  });

  it.each([
    ['two days', '2026-10-11T06:10:00Z'],
    ['ten days', '2026-10-03T06:10:00Z'],
    ['a year', '2025-10-13T06:10:00Z'],
  ])('starts now, not in the past, when the last run was %s ago', (_when, lastRun) => {
    expect(catchUpWindow(now, new Date(lastRun))).toEqual({ start: now, end: regular.end });
  });

  it('takes every lesson once, whichever days are missed and whenever the runs start', () => {
    const DAY_MS = 24 * HOUR_MS;
    const firstSlot = Date.parse('2026-10-01T06:00:00Z');
    let seed = 7;
    /** A repeatable "random" integer below `max`. */
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;

    const wrong: string[] = [];
    for (let round = 0; round < 40; round++) {
      // Three weeks; every third day has no run, the others start up to 23 h late.
      const runs = [new Date(firstSlot)];
      for (let day = 1; day < 21; day++) {
        if (random(3) > 0) runs.push(new Date(firstSlot + day * DAY_MS + random(23 * 60) * 60_000));
      }
      const windows = runs.map((run, i) => catchUpWindow(run, i === 0 ? null : runs[i - 1]));

      for (let hour = 24; hour < 21 * 24; hour++) {
        const lesson = firstSlot + hour * HOUR_MS + 30 * 60_000;
        const times = windows.filter((w) => +w.start <= lesson && lesson < +w.end).length;
        // A lesson is in reach of a run that comes before it and whose window it does not outlast.
        const inReach = runs.some((r, i) => +r <= lesson && lesson < +windows[i].end);
        if (times !== (inReach ? 1 : 0)) wrong.push(`${new Date(lesson).toISOString()}: ${times}`);
      }
    }
    expect(wrong.slice(0, 3)).toEqual([]);
  });
});
