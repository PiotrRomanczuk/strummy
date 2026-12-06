/**
 * Student Joined Email Template (to the teacher)
 *
 * Queued by tr_notify_student_joined (migration 20261206130000) the moment an
 * invited student's account first holds a credential — a password set from the
 * invite link, or a first Google sign-in. One per teacher and student.
 */

import {
  generateBaseEmailHtml,
  getConfiguredBaseUrl,
  createKicker,
  createSectionHeading,
  createGreeting,
  createParagraph,
} from './base-template';
import { escapeHtml } from './guardian-notice';
import { DEFAULT_LOCALE, type AppLocale } from '@/i18n/locales';

export type StudentJoinedData = {
  teacherName: string;
  studentName?: string;
  studentId?: string;
  locale?: AppLocale;
};

const COPY = {
  pl: {
    kicker: 'Uczeń dołączył',
    heading: (student: string) => `${student} jest w Strummy`,
    someone: 'Twój uczeń',
    body: 'ustawił(a) hasło i może się już logować. Od teraz widzi swoje lekcje, utwory i zadania.',
    cta: 'Zobacz ucznia',
    subject: (student: string) => `${student} dołączył do Strummy`,
  },
  en: {
    kicker: 'Student joined',
    heading: (student: string) => `${student} is on Strummy`,
    someone: 'Your student',
    body: 'set a password and can now sign in. From now on they see their lessons, songs and practice work.',
    cta: 'View student',
    subject: (student: string) => `${student} joined Strummy`,
  },
} as const;

export function generateStudentJoinedHtml(data: StudentJoinedData): string {
  const locale = data.locale ?? DEFAULT_LOCALE;
  const t = COPY[locale];
  const student = data.studentName?.trim() ? escapeHtml(data.studentName.trim()) : t.someone;
  const baseUrl = getConfiguredBaseUrl();
  const studentUrl = data.studentId
    ? `${baseUrl}/dashboard/users/${encodeURIComponent(data.studentId)}`
    : `${baseUrl}/dashboard/users`;

  const bodyContent = `
    ${createKicker(t.kicker)}
    ${createSectionHeading(t.heading(student))}
    ${createGreeting(escapeHtml(data.teacherName), locale)}
    ${createParagraph(`<strong>${student}</strong> ${t.body}`)}
  `;

  return generateBaseEmailHtml({
    subject: t.subject(student),
    preheader: t.subject(student),
    bodyContent,
    locale,
    // Fail closed: without a configured app URL there is no button.
    ...(baseUrl ? { ctaButton: { text: t.cta, url: studentUrl } } : {}),
  });
}
