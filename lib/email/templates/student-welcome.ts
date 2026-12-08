/**
 * Student Welcome Email Template
 *
 * Sent once, after an invited (or self-registered) student has completed
 * onboarding — queued by tr_notify_student_welcome (migration
 * 20261203135000), never together with the invite.
 */

import {
  generateBaseEmailHtml,
  getConfiguredBaseUrl,
  createKicker,
  createSectionHeading,
  createGreeting,
  createParagraph,
  createCardSection,
  createDetailRow,
  createSubsectionHeading,
  createNumberedFeatureList,
} from './base-template';
import { escapeHtml } from './guardian-notice';
import { studentWelcomeCopy } from './student-welcome-copy';
import { DEFAULT_LOCALE } from '@/i18n/locales';
import type { StudentWelcomeData } from '@/types/notifications';

/** Placeholders older queue rows carry instead of a real teacher name. */
const TEACHER_PLACEHOLDERS = new Set(['your teacher', 'guitar teacher']);

function realTeacherName(name: string | undefined): string | null {
  const trimmed = name?.trim();
  if (!trimmed || TEACHER_PLACEHOLDERS.has(trimmed.toLowerCase())) return null;
  return escapeHtml(trimmed);
}

export function generateStudentWelcomeHtml(data: StudentWelcomeData): string {
  const { studentName, firstLessonDate, locale = DEFAULT_LOCALE } = data;
  const t = studentWelcomeCopy[locale];
  const teacher = realTeacherName(data.teacherName);
  const baseUrl = getConfiguredBaseUrl();

  const intro = teacher
    ? t.introWithTeacher.replace('{teacher}', `<strong>${teacher}</strong>`)
    : t.introWithoutTeacher;
  const details = [
    teacher ? createDetailRow(t.teacherLabel, teacher) : '',
    firstLessonDate ? createDetailRow(t.firstLessonLabel, escapeHtml(firstLessonDate)) : '',
  ].join('');

  const bodyContent = `
    ${createKicker(t.kicker)}
    ${createSectionHeading(t.heading)}
    ${createGreeting(escapeHtml(studentName), locale)}
    ${createParagraph(intro)}
    ${details ? createCardSection(details) : ''}
    ${createSubsectionHeading(t.featuresHeading)}
    ${createNumberedFeatureList(t.features)}
    ${createParagraph(t.closing)}
  `;

  return generateBaseEmailHtml({
    subject: t.subject,
    preheader: teacher
      ? t.preheaderWithTeacher.replace('{teacher}', teacher)
      : t.preheaderWithoutTeacher,
    bodyContent,
    locale,
    footerNote: t.footerNote,
    // Fail closed: without a configured app URL there is no button rather
    // than a link to localhost or a placeholder domain.
    ...(baseUrl ? { ctaButton: { text: t.cta, url: `${baseUrl}/dashboard` } } : {}),
  });
}
