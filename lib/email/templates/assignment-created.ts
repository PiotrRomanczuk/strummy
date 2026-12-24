/**
 * Assignment Created Email Template
 *
 * Sent when a teacher creates a new assignment for a student.
 */

import {
  generateBaseEmailHtml,
  createKicker,
  createSectionHeading,
  createGreeting,
  createParagraph,
  createCardSection,
  createSubsectionHeading,
  createDetailRow,
  createStatusBadge,
  escapeHtml,
} from './base-template';
import { DEFAULT_LOCALE, type AppLocale } from '@/i18n/locales';

interface AssignmentCreatedData {
  studentName: string;
  assignmentTitle: string;
  assignmentDescription?: string;
  /** Written in the reader's language; absent for homework without a due date. */
  dueDate?: string;
  teacherName?: string;
  assignmentLink?: string;
  locale?: AppLocale;
}

const COPY = {
  en: {
    kicker: 'Assignments',
    heading: 'New assignment',
    intro: (teacher?: string) =>
      `Your teacher${teacher ? ` <strong>${teacher}</strong>` : ''} has given you a new assignment.`,
    dueDate: 'Due date',
    assignedBy: 'Assigned by',
    badge: 'New',
    outro: 'Get started early and reach out to your teacher if you have any questions!',
    footerNote: 'Good luck with your practice!',
    cta: 'View Assignment',
  },
  pl: {
    kicker: 'Zadania',
    heading: 'Nowe zadanie',
    intro: (teacher?: string) =>
      `Masz nowe zadanie${teacher ? ` od: <strong>${teacher}</strong>` : ' do wykonania'}.`,
    dueDate: 'Termin',
    assignedBy: 'Zadane przez',
    badge: 'Nowe',
    outro: 'Zacznij wcześniej, a jeśli masz pytania, napisz do nauczyciela!',
    footerNote: 'Powodzenia w ćwiczeniach!',
    cta: 'Zobacz zadanie',
  },
} as const;

export function generateAssignmentCreatedHtml(data: AssignmentCreatedData): string {
  const {
    studentName,
    assignmentTitle,
    assignmentDescription,
    dueDate,
    teacherName,
    assignmentLink,
    locale = DEFAULT_LOCALE,
  } = data;
  const t = COPY[locale];

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  const bodyContent = `
    ${createKicker(t.kicker)}
    ${createSectionHeading(t.heading)}
    ${createGreeting(studentName, locale)}
    ${createParagraph(t.intro(teacherName && escapeHtml(teacherName)))}

    ${createCardSection(`
      <div style="margin-bottom: 16px;">
        ${createSubsectionHeading(assignmentTitle)}
        ${assignmentDescription ? createParagraph(escapeHtml(assignmentDescription)) : ''}
      </div>
      ${dueDate ? createDetailRow(t.dueDate, dueDate) : ''}
      ${teacherName ? createDetailRow(t.assignedBy, teacherName) : ''}
      <div style="padding-top: 14px;">
        ${createStatusBadge(t.badge, 'info')}
      </div>
    `)}

    ${createParagraph(t.outro)}
  `;

  return generateBaseEmailHtml({
    subject: `${t.heading}: ${assignmentTitle}`,
    preheader: [assignmentTitle, dueDate && `${t.dueDate}: ${dueDate}`].filter(Boolean).join(' · '),
    bodyContent,
    locale,
    footerNote: t.footerNote,
    ctaButton: {
      text: t.cta,
      url: assignmentLink || `${baseUrl}/dashboard`,
    },
  });
}
