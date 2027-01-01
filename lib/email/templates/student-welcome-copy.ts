/**
 * Copy of the student welcome email, per locale.
 *
 * Kept beside the template rather than in ./i18n.ts so that dictionary stays
 * the chrome + pilot templates. The welcome goes out once the student has set
 * the account up (onboarding completed, migration 20261203135000), so it never
 * asks them to set a password or accept an invite.
 */

import type { AppLocale } from '@/i18n/locales';

type FeatureCopy = { title: string; description: string };

export interface StudentWelcomeCopy {
  subject: string;
  kicker: string;
  heading: string;
  /** Intro when the teacher is known; `{teacher}` is replaced with the bold name. */
  introWithTeacher: string;
  introWithoutTeacher: string;
  teacherLabel: string;
  firstLessonLabel: string;
  featuresHeading: string;
  features: FeatureCopy[];
  closing: string;
  footerNote: string;
  cta: string;
  preheaderWithTeacher: string;
  preheaderWithoutTeacher: string;
}

export const studentWelcomeCopy: Record<AppLocale, StudentWelcomeCopy> = {
  pl: {
    subject: 'Witaj w Strummy!',
    kicker: 'Witamy',
    heading: 'Twoje konto jest gotowe',
    introWithTeacher:
      'Konto w Strummy jest gotowe. Twój nauczyciel, {teacher}, będzie tu dodawać lekcje, piosenki i zadania do ćwiczenia.',
    introWithoutTeacher:
      'Konto w Strummy jest gotowe. Tu znajdziesz swoje lekcje, piosenki i zadania do ćwiczenia.',
    teacherLabel: 'Nauczyciel',
    firstLessonLabel: 'Pierwsza lekcja',
    featuresHeading: 'Co znajdziesz w panelu',
    features: [
      { title: 'Lekcje', description: 'Najbliższe terminy i to, co już przerobiliście.' },
      {
        title: 'Piosenki',
        description: 'Utwory, których się uczysz, i Twoje postępy w każdym z nich.',
      },
      { title: 'Zadania', description: 'Ćwiczenia od nauczyciela z terminami.' },
      { title: 'Dziennik ćwiczeń', description: 'Zapisuj czas ćwiczeń i śledź swoją regularność.' },
    ],
    closing: 'Ćwicz regularnie i pytaj nauczyciela o wszystko, co niejasne.',
    footerNote: 'Miłego grania!',
    cta: 'Przejdź do panelu',
    preheaderWithTeacher: 'Konto gotowe — lekcje z: {teacher}',
    preheaderWithoutTeacher: 'Twoje konto w Strummy jest gotowe',
  },
  en: {
    subject: 'Welcome to Strummy!',
    kicker: 'Welcome',
    heading: 'Your account is ready',
    introWithTeacher:
      'Your Strummy account is ready. Your teacher, {teacher}, will add your lessons, songs and practice work here.',
    introWithoutTeacher:
      'Your Strummy account is ready. Your lessons, songs and practice work will all be here.',
    teacherLabel: 'Your teacher',
    firstLessonLabel: 'First lesson',
    featuresHeading: "What you'll find on your dashboard",
    features: [
      { title: 'Lessons', description: 'Your upcoming schedule and what you have covered so far.' },
      { title: 'Songs', description: 'The songs you are learning and your progress on each.' },
      { title: 'Assignments', description: 'Practice work from your teacher, with due dates.' },
      { title: 'Practice log', description: 'Log your practice time and keep your streak going.' },
    ],
    closing: 'Practise regularly, and ask your teacher about anything that is unclear.',
    footerNote: 'Happy strumming!',
    cta: 'Go to your dashboard',
    preheaderWithTeacher: 'Your account is ready — lessons with {teacher}',
    preheaderWithoutTeacher: 'Your Strummy account is ready',
  },
};
