import en from '@/messages/en.json';
import pl from '@/messages/pl.json';
import { NOTIFICATION_TYPE_INFO } from '@/types/notifications';

/**
 * The reminder job runs once a day and takes the lessons 24 to 48 hours ahead
 * (lib/notifications/reminder-window.ts), so no text may promise 24 hours.
 */
describe('what the lesson reminder promises', () => {
  const texts = (messages: typeof en) => [
    messages.Settings.notifPrefsTypeLessonReminder24hLabel,
    messages.Settings.notifPrefsTypeLessonReminder24hDescription,
    messages.Unsubscribe.types.lesson_reminder_24h.label,
    messages.Unsubscribe.types.lesson_reminder_24h.description,
  ];
  const { label, description } = NOTIFICATION_TYPE_INFO.lesson_reminder_24h;

  it.each([
    ['en', texts(en), 'the day before'],
    ['pl', texts(pl as unknown as typeof en), 'dzień przed'],
    ['the English fallback', [label, description], 'the day before'],
  ])('%s: the day before, no number of hours', (_name, all, promise) => {
    expect(all.join(' ')).not.toMatch(/24/);
    expect(all.join(' ')).toContain(promise);
  });
});
