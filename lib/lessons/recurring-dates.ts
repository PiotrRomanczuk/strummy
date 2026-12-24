/**
 * Generate recurring lesson dates for a given day of week, time, and number of weeks.
 * Pure function -- no side effects, fully testable.
 *
 * Lessons are given in Warsaw, so a series keeps the hour a clock there shows: a
 * lesson at 17:00 stays at 17:00 when the clocks change. That hour is computed here,
 * whatever zone the machine is in: a server runs in UTC unless something sets its
 * zone, and the form's preview runs in the teacher's browser.
 */

const STUDIO_TIME_ZONE = 'Europe/Warsaw';
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

interface RecurringDateParams {
  dayOfWeek: number; // 0=Sun, 1=Mon, ..., 6=Sat; only read without a startDate
  time: string; // HH:mm in Warsaw; not read when startDate is a full datetime
  weeks: number;
  /** The first lesson: an ISO datetime, or a day alone (YYYY-MM-DD). Default: next occurrence of dayOfWeek. */
  startDate?: string;
}

const studioClock = new Intl.DateTimeFormat('en-US', {
  timeZone: STUDIO_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

/**
 * What a clock in Warsaw shows at `instant`, written down as if it were UTC. Counted
 * this way every day has 24 hours, so the same time next week is 7 * DAY_MS later.
 */
function toWallTime(instant: number): number {
  const part: Record<string, number> = {};
  for (const { type, value } of studioClock.formatToParts(instant)) part[type] = Number(value);
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
}

/** The moment at which a clock in Warsaw shows `wall`. */
function fromWallTime(wall: number): number {
  // The offset is read twice: the first guess can be on the other side of a clock change.
  const guess = wall - (toWallTime(wall) - wall);
  return wall - (toWallTime(guess) - guess);
}

const timeOfDayMs = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * 60 + minutes) * MINUTE_MS;
};

/** Midnight (wall time) of the next `dayOfWeek`; never today, a week later instead. */
function nextOccurrence(dayOfWeek: number): number {
  const now = toWallTime(Date.now());
  const today = now - (now % DAY_MS);
  const daysUntil = (dayOfWeek - new Date(today).getUTCDay() + 7) % 7 || 7;
  return today + daysUntil * DAY_MS;
}

function firstLesson({ dayOfWeek, time, startDate }: RecurringDateParams): number {
  if (!startDate) return nextOccurrence(dayOfWeek) + timeOfDayMs(time);
  // A day alone parses as midnight UTC, which is how wall time writes midnight.
  if (/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return Date.parse(startDate) + timeOfDayMs(time);
  return toWallTime(Date.parse(startDate));
}

/**
 * Generate an array of ISO datetime strings for recurring lessons.
 */
export function generateRecurringDates(params: RecurringDateParams): string[] {
  const first = firstLesson(params);
  return Array.from({ length: params.weeks }, (_, week) =>
    new Date(fromWallTime(first + week * 7 * DAY_MS)).toISOString()
  );
}

/**
 * Format an ISO date for display in the preview list.
 */
export function formatPreviewDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
