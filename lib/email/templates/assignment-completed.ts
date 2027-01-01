/**
 * Assignment Completed Email Template (to the teacher)
 *
 * Sent when a student finishes homework, by marking it complete or by playing
 * its chord drill to the end.
 */

import {
  generateBaseEmailHtml,
  getBaseUrl,
  createKicker,
  createSectionHeading,
  createGreeting,
  createParagraph,
  createCardSection,
  createDetailRow,
  createStatusBadge,
  escapeHtml,
} from './base-template';
import { DEFAULT_LOCALE, type AppLocale } from '@/i18n/locales';
import { formatMediumDate } from '@/lib/email/recipient-dates';

interface AssignmentCompletedData {
  teacherName: string;
  studentName?: string;
  assignmentTitle: string;
  /** `YYYY-MM-DD`, written in the reader's language; any other text is shown as it is. */
  completedDate: string;
  assignmentLink?: string;
  locale?: AppLocale;
}

const COPY = {
  en: {
    kicker: 'Assignments',
    heading: 'Assignment completed',
    someone: 'Your student',
    body: (student: string) => `<strong>${student}</strong> has completed an assignment.`,
    assignment: 'Assignment',
    completed: 'Completed',
    cta: 'View Assignment',
  },
  pl: {
    kicker: 'Zadania',
    heading: 'Zadanie wykonane',
    someone: 'Twój uczeń',
    body: (student: string) => `<strong>${student}</strong>: zadanie wykonane.`,
    assignment: 'Zadanie',
    completed: 'Wykonane',
    cta: 'Zobacz zadanie',
  },
} as const;

// Noon UTC is the same day in every time zone the reader may be in.
const dayText = (value: string, locale: AppLocale): string =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? formatMediumDate(new Date(`${value}T12:00:00Z`), locale)
    : value;

export function generateAssignmentCompletedHtml(data: AssignmentCompletedData): string {
  const locale = data.locale ?? DEFAULT_LOCALE;
  const t = COPY[locale];
  const student = data.studentName || t.someone;
  const title = data.assignmentTitle;

  const bodyContent = `
    ${createKicker(t.kicker)}
    ${createSectionHeading(t.heading)}
    ${createGreeting(data.teacherName, locale)}
    ${createParagraph(t.body(escapeHtml(student)))}

    ${createCardSection(`
      ${createDetailRow(t.assignment, title)}
      ${createDetailRow(t.completed, dayText(data.completedDate, locale))}
      <div style="padding-top: 14px;">
        ${createStatusBadge(t.completed, 'success')}
      </div>
    `)}
  `;

  return generateBaseEmailHtml({
    subject: `${t.heading}: ${title}`,
    preheader: `${student} · ${title}`,
    bodyContent,
    locale,
    ctaButton: { text: t.cta, url: data.assignmentLink || `${getBaseUrl()}/dashboard/assignments` },
  });
}
