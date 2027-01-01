/**
 * Lesson Cancellation Email Template
 *
 * Sent when a lesson is cancelled, to the student and their parent.
 */

import {
  generateBaseEmailHtml,
  createKicker,
  createSectionHeading,
  createGreeting,
  createParagraph,
  createGuardianNotice,
  escapeHtml,
  createCardSection,
  createDetailRow,
} from './base-template';
import { lessonCancelled } from './lesson-change.i18n';
import type { LessonCancellationData } from '@/types/notifications';

export function generateLessonCancellationHtml(data: LessonCancellationData): string {
  const { teacherName, lessonDate, lessonTime, reason, rescheduleLink, guardianFor } = data;
  const locale = data.locale ?? 'en';
  const t = lessonCancelled[locale];

  const bodyContent = `
    ${createKicker(t.kicker, 'urgent')}
    ${createSectionHeading(t.heading)}
    ${guardianFor ? createGuardianNotice(guardianFor, locale) : ''}
    ${createGreeting(data.studentName, locale)}
    ${createParagraph(guardianFor ? t.guardianIntro(escapeHtml(guardianFor)) : t.intro)}

    ${createCardSection(`
      ${createDetailRow(t.date, lessonDate)}
      ${createDetailRow(t.time, lessonTime)}
      ${teacherName ? createDetailRow(t.teacher, teacherName) : ''}
      ${reason ? createDetailRow(t.reason, reason) : ''}
    `)}

    ${createParagraph(t.outro)}
  `;

  return generateBaseEmailHtml({
    subject: t.subject,
    preheader: t.preheader(lessonDate),
    locale,
    bodyContent,
    tone: 'urgent',
    footerNote: t.footer,
    ctaButton: rescheduleLink ? { text: t.cta, url: rescheduleLink } : undefined,
  });
}
