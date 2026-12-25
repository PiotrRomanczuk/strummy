/**
 * The time window a reminder cron selects lessons from.
 *
 * A run has to pick up every lesson that will be `leadHours` away at some
 * point before the NEXT run, otherwise lessons fall between runs: with a daily
 * cron and the old fixed 23–25 h window, only lessons at 05:00–07:00 UTC ever
 * got a reminder. So the window starts `leadHours` ahead and spans one cron
 * cadence.
 *
 * The window belongs to the scheduled start, not to the moment the job runs. Vercel
 * Hobby starts the 06:00 cron at any minute of 06:xx, a different one each day:
 * counted from that minute, a run at 06:05 followed by one at 06:50 left out every
 * lesson between those two times. A run that starts late, or is repeated in the
 * afternoon, takes the same lessons as the one at 06:00 would have. `end` is
 * exclusive, so consecutive windows meet and a lesson belongs to exactly one.
 *
 * A day without a successful run leaves its lessons out; `catchUpWindow` adds them
 * to the next run.
 */

const HOUR_MS = 60 * 60 * 1000;

/** How far ahead of the lesson the "24h" reminder is meant to go out. */
export const LESSON_REMINDER_LEAD_HOURS = 24;

/**
 * How often the dispatcher runs — `vercel.json` schedules it once a day
 * (Vercel Hobby allows no shorter schedule). Change both together.
 */
export const DISPATCHER_CADENCE_HOURS = 24;

/** The UTC hour of that daily run. Change it together with `vercel.json` as well. */
export const DISPATCHER_HOUR_UTC = 6;

export interface ReminderWindow {
  start: Date;
  /** Exclusive: the first moment that belongs to the next run. */
  end: Date;
}

/** The scheduled start this run stands for: the last one at or before `now`. */
function scheduledStart(now: Date, cadenceHours: number): number {
  const cadence = cadenceHours * HOUR_MS;
  const offset = DISPATCHER_HOUR_UTC * HOUR_MS;
  return Math.floor((now.getTime() - offset) / cadence) * cadence + offset;
}

export function reminderWindow(
  now: Date,
  leadHours: number = LESSON_REMINDER_LEAD_HOURS,
  cadenceHours: number = DISPATCHER_CADENCE_HOURS
): ReminderWindow {
  const start = new Date(scheduledStart(now, cadenceHours) + leadHours * HOUR_MS);
  const end = new Date(start.getTime() + cadenceHours * HOUR_MS);
  return { start, end };
}

/**
 * The lesson reminder's window after a missed run: it starts where the last
 * successful run stopped, but never before `now`, because a lesson under way needs no
 * reminder. An outage of any length therefore adds at most the lessons of the
 * 24 hours before the regular window. Without a known last run nothing is added.
 */
export function catchUpWindow(now: Date, lastRun: Date | null): ReminderWindow {
  const window = reminderWindow(now);
  if (!lastRun) return window;
  const reached = reminderWindow(lastRun).end.getTime();
  const start = Math.max(now.getTime(), Math.min(window.start.getTime(), reached));
  return { start: new Date(start), end: window.end };
}
