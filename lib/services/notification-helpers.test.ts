/** Subjects and the default channel; a stored channel is in notification-helpers.rls.test.ts. */
import { NOTIFICATION_TYPE_INFO, type NotificationType } from '@/types/notifications';

import { getDefaultDeliveryChannel, getNotificationSubject } from './notification-helpers';

const TYPES = Object.keys(NOTIFICATION_TYPE_INFO) as NotificationType[];

/** What the subjects are filled with. */
const DATA = {
  lessonTitle: 'Barre',
  assignmentTitle: 'Skale durowe',
  songTitle: 'Etiuda',
  milestone: '10 lessons',
  studentName: 'Ola Kos',
  itemName: 'Pakiet 4',
  amount: '480,00 zł',
  lastDay: '5.01.2027',
  date: '2.01.2027',
  errorType: 'SMTP',
};

const BOTH: Partial<Record<NotificationType, { en: string; pl: string }>> = {
  lesson_reminder_24h: {
    en: 'Upcoming Lesson Reminder',
    pl: 'Przypomnienie o nadchodzącej lekcji',
  },
  lesson_recap: { en: 'Lesson Recap: Barre', pl: 'Podsumowanie lekcji: Barre' },
  lesson_cancelled: { en: 'Lesson Cancelled', pl: 'Lekcja odwołana' },
  lesson_rescheduled: { en: 'Lesson Rescheduled', pl: 'Zmiana terminu lekcji' },
  assignment_created: { en: 'New Assignment: Skale durowe', pl: 'Nowe zadanie: Skale durowe' },
  assignment_due_reminder: {
    en: 'Assignment Due Soon: Skale durowe',
    pl: 'Zadanie wkrótce mija termin: Skale durowe',
  },
  assignment_completed: {
    en: 'Assignment Completed: Skale durowe',
    pl: 'Zadanie wykonane: Skale durowe',
  },
  student_welcome: { en: 'Welcome to Strummy!', pl: 'Witaj w Strummy!' },
  student_joined: { en: 'Ola Kos joined Strummy', pl: 'Ola Kos dołączył do Strummy' },
  payment_requested: { en: 'Payment due: Pakiet 4', pl: 'Do zapłaty: Pakiet 4' },
  payment_reminder: { en: 'Overdue: Pakiet 4', pl: 'Minął termin płatności: Pakiet 4' },
  payment_received: {
    en: 'Payment received: Ola Kos, 480,00 zł',
    pl: 'Wpłata: Ola Kos, 480,00 zł',
  },
  credits_low: { en: 'Your paid lessons are running out', pl: 'Kończą się opłacone lekcje' },
  package_expiring: {
    en: 'Valid until 5.01.2027: Pakiet 4',
    pl: 'Karnet ważny do 5.01.2027: Pakiet 4',
  },
};

/** Mails that are still written in English only, text and subject alike: no Polish is claimed here. */
const ENGLISH_ONLY: Partial<Record<NotificationType, string>> = {
  assignment_overdue_alert: 'Overdue Assignment: Skale durowe',
  song_mastery_achievement: 'Congratulations! You Mastered "Etiuda"',
  milestone_reached: 'Milestone Reached: 10 lessons',
  trial_ending_reminder: 'Your Trial Period is Ending Soon',
  teacher_daily_summary: 'Daily Summary - 2.01.2027',
  weekly_progress_digest: 'Your Weekly Progress Report',
  calendar_conflict_alert: 'Calendar Conflict Detected',
  webhook_expiration_notice: 'Calendar Integration Expiring',
  admin_error_alert: 'System Error: SMTP',
};

/** In the inbox only: nobody reads a subject of theirs. */
const NEVER_MAILED: NotificationType[] = [
  'possible_duplicate_student',
  'theory_question_asked',
  'theory_question_answered',
  'song_request_submitted',
];

describe('getNotificationSubject', () => {
  it.each(Object.entries(BOTH) as [NotificationType, { en: string; pl: string }][])(
    'writes the subject of %s in both languages',
    (type, { en, pl }) => {
      expect(getNotificationSubject(type, DATA, 'en')).toBe(en);
      expect(getNotificationSubject(type, DATA, 'pl')).toBe(pl);
    }
  );

  it.each(Object.entries(ENGLISH_ONLY) as [NotificationType, string][])(
    'writes the English subject of %s',
    (type, subject) => {
      expect(getNotificationSubject(type, DATA, 'en')).toBe(subject);
    }
  );

  it('the lists above name every type', () => {
    expect([...Object.keys(BOTH), ...Object.keys(ENGLISH_ONLY), ...NEVER_MAILED].sort()).toEqual(
      [...TYPES].sort()
    );
  });

  it('is English when no language is given', () => {
    expect(getNotificationSubject('lesson_reminder_24h', {})).toBe('Upcoming Lesson Reminder');
  });

  it('says that a cancelled lesson takes place after all', () => {
    const subject = (locale: 'pl' | 'en') =>
      getNotificationSubject('lesson_rescheduled', { isRestored: true }, locale);
    expect(subject('pl')).toBe('Lekcja jednak się odbędzie');
    expect(subject('en')).toBe('Lesson Takes Place After All');
  });

  it.each([
    [
      'lesson_recap',
      'Lesson Recap: Your Recent Lesson',
      'Podsumowanie lekcji: Twoja ostatnia lekcja',
    ],
    ['student_joined', 'Your student joined Strummy', 'Uczeń dołączył do Strummy'],
  ] as const)('has words for a %s without a title or a name', (type, en, pl) => {
    expect(getNotificationSubject(type, {}, 'en')).toBe(en);
    expect(getNotificationSubject(type, {}, 'pl')).toBe(pl);
  });
});

it.each(TYPES)('%s goes by e-mail by default', (type) => {
  expect(getDefaultDeliveryChannel(type)).toBe('email');
});
