/**
 * Formatting for the practice log. Dates use one explicit time zone: the app
 * has no per-user zone, and a bare toLocale*() follows the runtime's own, so
 * the server and the browser printed different hours (hydration mismatch).
 */
export const PRACTICE_TIME_ZONE = 'Europe/Warsaw';

const localeTag = (locale: string): string => (locale.startsWith('en') ? 'en-US' : locale);

/** A total of minutes as the key of `Practice.duration*` and its values: "6 h 20 min", "2 h", "45 min". */
export const durationParts = (
  totalMinutes: number
): { key: 'durationHM' | 'durationH' | 'durationUnit'; values: Record<string, number> } => {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return { key: 'durationUnit', values: { minutes } };
  if (minutes === 0) return { key: 'durationH', values: { hours } };
  return { key: 'durationHM', values: { hours, minutes } };
};

const dayKey = (date: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: PRACTICE_TIME_ZONE }).format(date);

/** The day-and-time of a session, split so the caller can word "today" per locale. */
export const sessionWhen = (
  iso: string,
  locale: string,
  now: Date = new Date()
): { isToday: boolean; date: string; time: string } => {
  const at = new Date(iso);
  const tag = localeTag(locale);
  return {
    isToday: dayKey(at) === dayKey(now),
    date: at.toLocaleDateString(tag, {
      day: 'numeric',
      month: 'short',
      timeZone: PRACTICE_TIME_ZONE,
    }),
    time: at.toLocaleTimeString(tag, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: PRACTICE_TIME_ZONE,
    }),
  };
};
