/**
 * Lesson Reminder Email Template
 *
 * Sent the day before a scheduled lesson (24 to 48 hours ahead, see reminder-window.ts).
 */

import {
  generateBaseEmailHtml,
  createKicker,
  createSectionHeading,
  createGreeting,
  createParagraph,
  createCardSection,
  createDetailRow,
  createGuardianNotice,
} from './base-template';
import { DEFAULT_LOCALE, type AppLocale } from '@/i18n/locales';
import { lessonReminder } from './i18n';

export interface LessonReminderData {
  studentName: string;
  lessonDate: string;
  lessonTime: string;
  location?: string;
  agenda?: string;
  locale?: AppLocale;
  /** Set when the email goes to a parent: the child the lesson is for. */
  guardianFor?: string;
}

export function generateLessonReminderHtml(data: LessonReminderData): string {
  const {
    studentName,
    lessonDate,
    lessonTime,
    location,
    agenda,
    locale = DEFAULT_LOCALE,
    guardianFor,
  } = data;
  const t = lessonReminder[locale];

  const bodyContent = `
    ${createKicker(t.kicker)}
    ${createSectionHeading(t.heading)}
    ${guardianFor ? createGuardianNotice(guardianFor, locale) : ''}
    ${createGreeting(studentName, locale)}
    ${createParagraph(t.intro)}

    ${createCardSection(`
      ${createDetailRow(t.date, lessonDate)}
      ${createDetailRow(t.time, lessonTime)}
      ${location ? createDetailRow(t.location, location) : ''}
      ${agenda ? createDetailRow(t.agenda, agenda) : ''}
    `)}
  `;

  return generateBaseEmailHtml({
    subject: t.subject,
    preheader: t.preheader(lessonDate, lessonTime),
    bodyContent,
    locale,
    footerNote: t.footerNote,
    ctaButton: {
      text: t.cta,
      url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/dashboard`,
    },
  });
}
