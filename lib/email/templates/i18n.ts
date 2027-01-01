/**
 * Email translation dictionary.
 *
 * Separate from the app's `messages/*.json` (next-intl) on purpose — emails
 * are generated server-side with no request/cookie context, and transactional
 * copy needs its own register (more formal "Dear {name}," vs. an in-app
 * toast). Only the base template chrome and the templates listed in
 * `PILOT_TEMPLATES` below are translated so far; everything else defaults to
 * English until ported. See lib/email/templates/README (scope note in the
 * 2026-08-03 email-redesign-v2 PR) for the rollout plan.
 */

import type { AppLocale } from '@/i18n/locales';

/** Templates with real Polish copy today — expand as more are ported. */
export const PILOT_TEMPLATES = [
  'lesson_reminder_24h',
  'lesson_recap',
  'assignment_due_reminder',
  'assignment_created',
  'assignment_completed',
  'lesson_cancelled',
  'lesson_rescheduled',
] as const;

export const emailChrome = {
  en: {
    tagline: 'Guitar Student Management',
    viewDashboard: 'View Dashboard',
    notificationSettings: 'Notification Settings',
    receivingBecause: "You're receiving this email because you have an account with Strummy.",
    unsubscribe: 'Unsubscribe from emails of this kind',
    allRightsReserved: 'All rights reserved',
  },
  pl: {
    tagline: 'Zarządzanie uczniami gitary',
    viewDashboard: 'Przejdź do panelu',
    notificationSettings: 'Ustawienia powiadomień',
    receivingBecause: 'Otrzymujesz tę wiadomość, ponieważ masz konto w Strummy.',
    unsubscribe: 'Wypisz się z e-maili tego rodzaju',
    allRightsReserved: 'Wszelkie prawa zastrzeżone',
  },
} as const;

/** Opening line of a lesson email sent to a parent instead of (or as well as) the child. */
export function guardianNotice(locale: AppLocale, childName: string): string {
  return locale === 'pl'
    ? `Ta wiadomość dotyczy lekcji ucznia: <strong>${childName}</strong>. Dostajesz ją jako rodzic lub opiekun.`
    : `This message is about a lesson for <strong>${childName}</strong>. You receive it as their parent or guardian.`;
}

export function greeting(locale: AppLocale, name: string): string {
  return locale === 'pl' ? `Cześć ${name},` : `Dear ${name},`;
}

export const lessonReminder = {
  en: {
    subject: 'Upcoming Lesson Reminder',
    kicker: 'Lessons',
    heading: 'Your next lesson',
    intro: 'A friendly reminder about your upcoming guitar lesson &mdash; here are the details.',
    preheader: (date: string, time: string) => `Lesson on ${date} at ${time}`,
    date: 'Date',
    time: 'Time',
    location: 'Location',
    agenda: 'Planned agenda',
    cta: 'View Dashboard',
    footerNote: 'See you soon!',
  },
  pl: {
    subject: 'Przypomnienie o nadchodzącej lekcji',
    kicker: 'Lekcje',
    heading: 'Twoja najbliższa lekcja',
    intro: 'Przypominamy o nadchodzącej lekcji gry na gitarze &mdash; oto szczegóły.',
    preheader: (date: string, time: string) => `Lekcja: ${date}, godz. ${time}`,
    date: 'Data',
    time: 'Godzina',
    location: 'Miejsce',
    agenda: 'Plan zajęć',
    cta: 'Przejdź do panelu',
    footerNote: 'Do zobaczenia wkrótce!',
  },
} as const;

/** Stages of a lesson song under the names the app uses (`Songs.stage*` in messages/*.json). */
export const songStage: Record<AppLocale, Record<string, string>> = {
  en: {
    to_learn: 'To learn',
    started: 'Started',
    slow_tempo: 'Slow tempo',
    remembered: 'Remembered',
    with_author: 'Play-along',
    mastered: 'Mastered',
  },
  pl: {
    to_learn: 'Do nauki',
    started: 'Rozpoczęty',
    slow_tempo: 'Wolne tempo',
    remembered: 'Zapamiętany',
    with_author: 'Gra z nagraniem',
    mastered: 'Opanowany',
  },
};

export const lessonRecap = {
  en: {
    kicker: 'Lessons',
    heading: 'Lesson summary',
    preheader: (date: string) => `Your lesson recap for ${date}`,
    intro: (date: string) => `Here's a summary of your lesson on <strong>${date}</strong>.`,
    topic: 'Topic',
    teacherNotes: "Teacher's notes",
    songsPracticed: 'Songs practiced',
    cta: 'View Dashboard',
    ctaLesson: 'Open the lesson',
    subject: (date: string) => `Lesson Summary - ${date}`,
    footerNote: 'Keep practicing!',
  },
  pl: {
    kicker: 'Lekcje',
    heading: 'Podsumowanie lekcji',
    preheader: (date: string) => `Podsumowanie lekcji z ${date}`,
    intro: (date: string) => `Oto podsumowanie Twojej lekcji z dnia <strong>${date}</strong>.`,
    topic: 'Temat',
    teacherNotes: 'Notatki nauczyciela',
    songsPracticed: 'Utwory ćwiczone na lekcji',
    cta: 'Przejdź do panelu',
    ctaLesson: 'Otwórz lekcję',
    subject: (date: string) => `Podsumowanie lekcji z ${date}`,
    footerNote: 'Ćwicz dalej!',
  },
} as const;

export const assignmentDueReminder = {
  en: {
    subject: (title: string) => `Assignment Due Soon: ${title}`,
    kicker: 'Assignments',
    heading: 'Assignment due soon',
    intro:
      'This is a friendly reminder that you have an assignment due soon. Make sure to complete it before the deadline!',
    dueDate: 'Due date',
    dueSoon: 'Due soon',
    outro:
      'Make sure to practice and complete all the tasks before the deadline. If you need help or have questions, reach out to your teacher!',
    cta: 'View Assignment',
    footerNote: 'Keep up the great work!',
  },
  pl: {
    subject: (title: string) => `Zadanie wkrótce mija termin: ${title}`,
    kicker: 'Zadania',
    heading: 'Zbliża się termin zadania',
    intro:
      'Przypominamy, że zbliża się termin wykonania jednego z Twoich zadań. Postaraj się ukończyć je przed terminem!',
    dueDate: 'Termin',
    dueSoon: 'Zbliża się termin',
    outro:
      'Pamiętaj o ćwiczeniach i wykonaniu wszystkich zadań przed terminem. Jeśli potrzebujesz pomocy, skontaktuj się z nauczycielem!',
    cta: 'Zobacz zadanie',
    footerNote: 'Tak trzymaj!',
  },
} as const;
