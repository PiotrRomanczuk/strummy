/**
 * Lesson Restored Email Template
 *
 * Sent when a cancelled lesson is planned again for the same time, to the student
 * and their parent, who already have the mail that it was cancelled.
 */
import type { LessonCancellationData } from '@/types/notifications';

import {
  createCardSection,
  createDetailRow,
  createGreeting,
  createGuardianNotice,
  createKicker,
  createParagraph,
  createSectionHeading,
  escapeHtml,
  generateBaseEmailHtml,
} from './base-template';
import { lessonRestored } from './lesson-change.i18n';

export type LessonRestoredData = Omit<LessonCancellationData, 'reason' | 'rescheduleLink'>;

export function generateLessonRestoredHtml(data: LessonRestoredData): string {
  const { studentName, teacherName, lessonDate, lessonTime, guardianFor, locale = 'en' } = data;
  const t = lessonRestored[locale];
  const rows = [createDetailRow(t.date, lessonDate), createDetailRow(t.time, lessonTime)];
  if (teacherName) rows.push(createDetailRow(t.teacher, teacherName));

  return generateBaseEmailHtml({
    subject: t.subject,
    preheader: t.preheader(lessonDate),
    locale,
    bodyContent: [
      createKicker(t.kicker),
      createSectionHeading(t.heading),
      guardianFor ? createGuardianNotice(guardianFor, locale) : '',
      createGreeting(studentName, locale),
      createParagraph(guardianFor ? t.guardianIntro(escapeHtml(guardianFor)) : t.intro),
      createCardSection(rows.join('')),
      createParagraph(t.outro),
    ].join(''),
    footerNote: t.footer,
  });
}
