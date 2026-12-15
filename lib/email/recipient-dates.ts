import { isAppLocale, type AppLocale } from '@/i18n/locales';

/**
 * Dates and times in reminder e-mails and notifications, written for the
 * person who reads them (#3739): their language, studio time.
 *
 * The crons used `toLocale*('en-US')` with no time zone, so a Polish student
 * read "4:50 AM" — English, 12-hour, and in the server's zone (UTC on Vercel),
 * one or two hours off Warsaw. Lessons are given in Warsaw.
 */
export const STUDIO_TIME_ZONE = 'Europe/Warsaw';

const INTL_LOCALE: Record<AppLocale, string> = { en: 'en-US', pl: 'pl-PL' };

/** The recipient's app locale from `profiles.locale`; unknown values fall back to English. */
export function recipientLocale(value: string | null | undefined): AppLocale {
  return isAppLocale(value) ? value : 'en';
}

function format(date: Date, locale: AppLocale, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleString(INTL_LOCALE[locale], { timeZone: STUDIO_TIME_ZONE, ...options });
}

/** "Wednesday, December 16, 2026" / "środa, 16 grudnia 2026". */
export function formatLongDate(date: Date, locale: AppLocale): string {
  return format(date, locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

/** "Dec 16" / "16 gru". */
export function formatShortDate(date: Date, locale: AppLocale): string {
  return format(date, locale, { month: 'short', day: 'numeric' });
}

/** "Wed, Dec 16" / "śr., 16 gru". */
export function formatDayLabel(date: Date, locale: AppLocale): string {
  return format(date, locale, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "December 16, 2026" / "16 grudnia 2026". */
export function formatMediumDate(date: Date, locale: AppLocale): string {
  return format(date, locale, { year: 'numeric', month: 'long', day: 'numeric' });
}

/** "4:50 PM" / "16:50" — the hour cycle each language expects. */
export function formatTime(date: Date, locale: AppLocale): string {
  return format(date, locale, { hour: 'numeric', minute: '2-digit' });
}
