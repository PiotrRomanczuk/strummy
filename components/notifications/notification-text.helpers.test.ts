import { createTranslator } from 'next-intl';

import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';
import { formatLongDate, formatTime } from '@/lib/email/recipient-dates';
import { guardianInAppContent } from '@/lib/services/notification-guardian';
import { generateInAppContent } from '@/lib/services/notification-in-app-content';
import type { NotificationType } from '@/types/notifications';
import {
  localizeNotification,
  type NotificationTextSource,
  type NotificationTextTranslator,
} from './notification-text.helpers';

const translator = (locale: 'en' | 'pl'): NotificationTextTranslator =>
  createTranslator({
    locale,
    messages: locale === 'en' ? enMessages : plMessages,
    namespace: 'Notifications',
  }) as unknown as NotificationTextTranslator;

const tEn = translator('en');
const tPl = translator('pl');

/** A stored row, exactly as `generateInAppContent` writes it. */
const stored = (type: NotificationType, data: Record<string, unknown>): NotificationTextSource => {
  const content = generateInAppContent(type, data);
  return {
    notification_type: type,
    title: content.title,
    body: content.body,
    action_label: content.actionLabel ?? null,
  };
};

const SAMPLES: Array<[NotificationType, Record<string, unknown>]> = [
  ['lesson_reminder_24h', { lessonDate: 'Tuesday, December 15, 2026', lessonTime: '4:00 PM' }],
  ['lesson_recap', { lessonTitle: 'Barre chords' }],
  ['lesson_cancelled', { lessonDate: 'Mon, Dec 1' }],
  ['lesson_rescheduled', { newDate: 'Tue 5:00 PM' }],
  ['assignment_created', { assignmentTitle: 'Slow run-through', dueDate: 'Dec 3' }],
  ['assignment_due_reminder', { assignmentTitle: 'Slow run-through', dueDate: 'tomorrow' }],
  ['assignment_overdue_alert', { assignmentTitle: 'Slow run-through', daysOverdue: 3 }],
  ['assignment_completed', { studentName: 'Emma Wright', assignmentTitle: 'Wonderwall intro' }],
  ['song_mastery_achievement', { songTitle: 'Wonderwall', songArtist: 'Oasis' }],
  ['milestone_reached', { milestone: '10 lessons' }],
  ['student_welcome', { studentName: 'Ola' }],
  ['trial_ending_reminder', { daysRemaining: 'in 3 days' }],
  ['possible_duplicate_student', { studentName: 'Emma Wright', similarName: 'Emma Wright' }],
  [
    'possible_duplicate_student',
    { studentName: 'Emma Wright', similarName: 'Ola Nowak', sameBy: 'phone' },
  ],
  ['theory_question_asked', { studentName: 'Emma Wright', lessonTitle: 'Open chords' }],
  ['theory_question_answered', { lessonTitle: 'Open chords' }],
  ['song_request_submitted', { studentName: 'Emma Wright', songTitle: 'Zombie' }],
  ['payment_requested', { itemName: 'Pakiet 4', amount: 'PLN 480.00', dueDate: '08/01/2027' }],
  ['payment_requested', { itemName: 'Pakiet 4', amount: 'PLN 480.00' }],
  ['payment_reminder', { itemName: 'Pakiet 4', amount: 'PLN 480.00', dueDate: '08/01/2027' }],
  ['payment_received', { itemName: 'Pakiet 4', amount: 'PLN 480.00', studentName: 'Emma Wright' }],
  ['credits_low', { lessonsLeft: 1 }],
  ['package_expiring', { itemName: 'Pakiet 4', lastDay: '8.01.2027', lessonsLeft: 3 }],
  ['teacher_daily_summary', { completedLessons: 4 }],
  ['weekly_progress_digest', { lessonsCompleted: 5, songsMastered: 2 }],
  ['calendar_conflict_alert', { conflictDate: 'Dec 2' }],
  ['webhook_expiration_notice', { integration: 'Google Calendar', expiresAt: 'tomorrow' }],
  ['admin_error_alert', { errorType: 'Timeout' }],
];

describe('localizeNotification', () => {
  describe.each(SAMPLES)('%s', (type, data) => {
    it('reads back as the generated English text under en', () => {
      const row = stored(type, data);
      const text = localizeNotification(row, tEn);
      // The welcome copy no longer names the app's old working title.
      const expectedBody = row.body?.replace('Guitar CRM', 'Strummy');
      expect(text).toEqual({
        title: row.title,
        body: expectedBody,
        actionLabel: row.action_label,
      });
    });

    it('is translated under pl: no English title, body or action left', () => {
      const row = stored(type, data);
      const text = localizeNotification(row, tPl);
      expect(text.title).not.toBe(row.title);
      expect(text.body).not.toBe(row.body);
      expect(text.actionLabel).not.toBe(row.action_label);
    });
  });

  it('reads the copy for a parent back, in both languages', () => {
    const { title, body } = guardianInAppContent('credits_low', {
      guardianFor: 'Ola',
      lessonsLeft: 0,
    });
    const row = { notification_type: 'credits_low', title, body, action_label: null };
    expect(localizeNotification(row, tEn).body).toBe('Ola: paid lessons left: 0');
    expect(localizeNotification(row, tPl).body).toBe('Ola: pozostałe opłacone lekcje: 0');
  });

  it('reads back the copy for a parent whose child has an expiring package', () => {
    const { title, body, actionUrl } = guardianInAppContent('package_expiring', {
      guardianFor: 'Ola',
      studentId: 'child-1',
      itemName: 'Pakiet 4',
      lastDay: '8.01.2027',
      lessonsLeft: 3,
    });
    const row = { notification_type: 'package_expiring', title, body, action_label: null };
    expect(localizeNotification(row, tPl)).toMatchObject({
      title: 'Karnet niedługo straci ważność',
      body: 'Ola: „Pakiet 4” jest ważny do 8.01.2027. Pozostałe lekcje: 3',
    });
    expect(actionUrl).toBe('/dashboard/billing?child=child-1');
  });

  it('writes the completed-assignment notification in Polish', () => {
    const text = localizeNotification(
      stored('assignment_completed', {
        studentName: 'Emma Wright',
        assignmentTitle: 'E2E Interact Assignment',
      }),
      tPl
    );
    expect(text).toEqual({
      title: 'Zadanie wykonane',
      body: 'Emma Wright: ukończono zadanie „E2E Interact Assignment”',
      actionLabel: 'Zobacz zadanie',
    });
  });

  it('keeps the placeholder variants readable when the generator had no value', () => {
    expect(localizeNotification(stored('lesson_reminder_24h', {}), tPl).body).toBe(
      'Masz lekcję o wyznaczonej porze'
    );
    expect(
      localizeNotification(stored('assignment_created', { assignmentTitle: 'Etiuda' }), tPl).body
    ).toBe('„Etiuda” — termin wkrótce');
  });

  it.each([
    [1, '1 dzień'],
    [2, '2 dni'],
    [5, '5 dni'],
    [22, '22 dni'],
  ])('declines Polish days overdue: %i -> %s', (days, expected) => {
    const text = localizeNotification(
      stored('assignment_overdue_alert', { assignmentTitle: 'Etiuda', daysOverdue: days }),
      tPl
    );
    expect(text.body).toBe(`Zadanie „Etiuda” jest po terminie o ${expected}`);
  });

  describe('a lesson reminder names the day, never "tomorrow"', () => {
    /** The notice as the job writes it for a Polish reader. */
    const reminder = (at: string) => {
      const date = new Date(at);
      return stored('lesson_reminder_24h', {
        lessonDate: formatLongDate(date, 'pl'),
        lessonTime: formatTime(date, 'pl'),
      });
    };

    // After a colon the day needs no "we wtorek" / "w środę" form.
    it.each([
      ['2026-12-14T16:00:00Z', 'poniedziałek, 14 grudnia 2026, godz. 17:00'],
      ['2026-12-15T16:00:00Z', 'wtorek, 15 grudnia 2026, godz. 17:00'],
      ['2027-01-06T08:30:00Z', 'środa, 6 stycznia 2027, godz. 9:30'],
      ['2027-07-01T15:00:00Z', 'czwartek, 1 lipca 2027, godz. 17:00'],
      ['2027-02-26T16:00:00Z', 'piątek, 26 lutego 2027, godz. 17:00'],
      ['2027-05-08T10:15:00Z', 'sobota, 8 maja 2027, godz. 12:15'],
      // Still Saturday in UTC, Sunday in Warsaw.
      ['2027-08-14T22:05:00Z', 'niedziela, 15 sierpnia 2027, godz. 0:05'],
    ])('reads naturally in Polish: %s', (at, when) => {
      expect(localizeNotification(reminder(at), tPl)).toMatchObject({
        title: 'Nadchodząca lekcja',
        body: `Twoja lekcja: ${when}`,
      });
    });

    it("tells a parent whose lesson it is, in the parent's language", () => {
      const row = {
        ...reminder('2026-12-15T16:00:00Z'),
        body: 'Zosia has a lesson on wtorek, 15 grudnia 2026 at 17:00',
      };
      expect(localizeNotification(row, tPl).body).toBe(
        'Lekcja (Zosia): wtorek, 15 grudnia 2026, godz. 17:00'
      );
    });

    it('still translates the notices stored before the day was named', () => {
      const row = {
        notification_type: 'lesson_reminder_24h',
        title: 'Lesson Tomorrow',
        body: 'You have a lesson at 17:00',
        action_label: 'View Lesson',
      };
      expect(localizeNotification(row, tPl)).toEqual({
        title: 'Lekcja jutro',
        body: 'Masz lekcję o 17:00',
        actionLabel: 'Zobacz lekcję',
      });
      expect(localizeNotification(row, tEn)).toMatchObject({ title: row.title, body: row.body });
    });
  });

  it('leaves rows with custom text untouched', () => {
    const custom: NotificationTextSource = {
      notification_type: 'assignment_completed',
      title: 'Kuba skończył zadanie',
      body: 'Wstęp Hotel California — czyste przejście w 100 BPM.',
      action_label: 'Otwórz',
    };
    expect(localizeNotification(custom, tPl)).toEqual({
      title: custom.title,
      body: custom.body,
      actionLabel: custom.action_label,
    });
  });

  it('keeps the stored body when it no longer matches the template', () => {
    const row = { ...stored('assignment_completed', {}), body: 'Something else entirely' };
    const text = localizeNotification(row, tPl);
    expect(text.title).toBe('Zadanie wykonane');
    expect(text.body).toBe('Something else entirely');
  });

  it('passes unknown types and empty bodies through', () => {
    const row: NotificationTextSource = {
      notification_type: 'future_type',
      title: 'Hello',
      body: null,
      action_label: null,
    };
    expect(localizeNotification(row, tPl)).toEqual({
      title: 'Hello',
      body: null,
      actionLabel: null,
    });
  });
});
