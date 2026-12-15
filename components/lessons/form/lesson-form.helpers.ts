import { generateRecurringDates } from '@/lib/lessons/recurring-dates';

/**
 * The form keeps one `datetime-local` string ("2026-04-30T16:00") but the
 * Claude Design form asks for Date and Time separately. These convert between
 * the two without losing a half-filled value.
 */
export const splitLocal = (local: string): { date: string; time: string } => {
  const [date = '', time = ''] = local.split('T');
  return { date, time: time.slice(0, 5) };
};

export const joinLocal = (date: string, time: string): string =>
  date || time ? `${date}T${time}` : '';

/** ISO instant → the `datetime-local` string in the browser's time zone. */
export const toLocalInput = (iso: string): string => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** next-intl locale → BCP 47 tag for `Intl` (Polish dates, never a fixed en-US). */
export const localeTag = (locale: string): string => (locale === 'pl' ? 'pl-PL' : 'en-US');

const toDate = (local: string): Date | null => {
  if (!local) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const formatClock = (d: Date, locale: string): string =>
  d.toLocaleTimeString(localeTag(locale), { hour: '2-digit', minute: '2-digit', hour12: false });

/** "wtorek, 15 grudnia 2026 · 17:00", or null while the pair is incomplete. */
export const formatLessonMoment = (local: string, locale: string): string | null => {
  const d = toDate(local);
  if (!d) return null;
  const tag = localeTag(locale);
  const day = d.toLocaleDateString(tag, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return `${day} · ${formatClock(d, locale)}`;
};

/** The dates a weekly series creates: the same function the server uses. */
export const seriesDates = (local: string, weeks: number): Date[] => {
  const d = toDate(local);
  if (!d) return [];
  const pad = (n: number) => String(n).padStart(2, '0');
  return generateRecurringDates({
    dayOfWeek: d.getDay(),
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    weeks,
    startDate: d.toISOString(),
  }).map((iso) => new Date(iso));
};

/** "15.12" style day and month for the list of series dates. */
export const formatShortDate = (d: Date, locale: string): string =>
  d.toLocaleDateString(localeTag(locale), { day: '2-digit', month: '2-digit' });
