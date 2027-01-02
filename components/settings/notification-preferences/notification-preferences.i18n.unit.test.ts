import en from '@/messages/en.json';
import pl from '@/messages/pl.json';
import { NOTIFICATION_TYPE_INFO } from '@/types/notifications';

/**
 * The reminder job runs once a day and takes the lessons 24 to 48 hours ahead
 * (lib/notifications/reminder-window.ts), so every text that names a time says
 * "the day before" and none names hours.
 */
const { Settings: enSettings, Unsubscribe: enUnsubscribe } = en;
const { Settings: plSettings, Unsubscribe: plUnsubscribe } = pl;
const fallback = NOTIFICATION_TYPE_INFO.lesson_reminder_24h;

const HOURS = /\d|\bhours?\b|godzin/i;

describe('what the lesson reminder promises', () => {
  it.each([
    [
      'English, settings',
      enSettings.notifPrefsTypeLessonReminder24hDescription,
      'the day before your scheduled lesson',
    ],
    [
      'English, unsubscribe page',
      enUnsubscribe.types.lesson_reminder_24h.description,
      'the day before your scheduled lesson',
    ],
    ['English, fallback', fallback.description, 'the day before your scheduled lesson'],
    [
      'Polish, settings',
      plSettings.notifPrefsTypeLessonReminder24hDescription,
      'dzień przed zaplanowaną lekcją',
    ],
    [
      'Polish, unsubscribe page',
      plUnsubscribe.types.lesson_reminder_24h.description,
      'dzień przed zaplanowaną lekcją',
    ],
    [
      'English, unsubscribe label',
      enUnsubscribe.types.lesson_reminder_24h.label,
      '(the day before)',
    ],
    [
      'Polish, unsubscribe label',
      plUnsubscribe.types.lesson_reminder_24h.label,
      '(dzień wcześniej)',
    ],
  ])('%s: the day before, no hours', (_where, text, promise) => {
    expect(text).toContain(promise);
    expect(text).not.toMatch(HOURS);
  });

  it.each([
    ['English, settings', enSettings.notifPrefsTypeLessonReminder24hLabel, 'Lesson Reminders'],
    ['English, fallback', fallback.label, 'Lesson Reminders'],
    ['Polish, settings', plSettings.notifPrefsTypeLessonReminder24hLabel, 'Przypomnienia o lekcji'],
  ])('%s label: names no time', (_where, label, expected) => {
    expect(label).toBe(expected);
  });
});
