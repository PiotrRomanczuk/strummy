/**
 * Lesson Rescheduled Email Template
 *
 * Sent when a lesson is moved to another time, to the student and their parent.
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
import { lessonRescheduled } from './lesson-change.i18n';
import type { LessonRescheduledData } from '@/types/notifications';

export function generateLessonRescheduledHtml(data: LessonRescheduledData): string {
  const { teacherName, guardianFor } = data;
  const locale = data.locale ?? 'en';
  const t = lessonRescheduled[locale];
  const previous = t.moment(data.oldDate, data.oldTime);
  const next = t.moment(data.newDate, data.newTime);

  const bodyContent = `
    ${createKicker(t.kicker)}
    ${createSectionHeading(t.heading)}
    ${guardianFor ? createGuardianNotice(guardianFor, locale) : ''}
    ${createGreeting(data.studentName, locale)}
    ${createParagraph(guardianFor ? t.guardianIntro(escapeHtml(guardianFor)) : t.intro)}

    ${createCardSection(`
      <div style="text-align: center; margin-bottom: 16px;">
        <p style="margin: 0 0 4px 0; font-family: Georgia, 'Times New Roman', Times, serif; font-size: 11px; color: #85806f; text-transform: uppercase; letter-spacing: 0.16em; font-weight: 600;">
          ${t.previous}
        </p>
        <p style="margin: 0; color: #85806f; font-family: Georgia, 'Times New Roman', Times, serif; font-size: 15px; text-decoration: line-through;">
          ${escapeHtml(previous)}
        </p>
      </div>

      <div style="text-align: center; margin: 16px 0;">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle;">
          <path d="M19 9L12 16L5 9" stroke="#b68235" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>

      <div style="text-align: center; margin-top: 16px;">
        <p style="margin: 0 0 4px 0; font-family: Georgia, 'Times New Roman', Times, serif; font-size: 11px; color: #85806f; text-transform: uppercase; letter-spacing: 0.16em; font-weight: 600;">
          ${t.next}
        </p>
        <p style="margin: 0; color: #201f1d; font-family: Georgia, 'Times New Roman', Times, serif; font-size: 18px; font-weight: 700;">
          ${escapeHtml(next)}
        </p>
      </div>
    `)}

    ${teacherName ? createDetailRow(t.teacher, teacherName) : ''}
    ${createParagraph(t.outro)}
  `;

  return generateBaseEmailHtml({
    subject: t.subject,
    preheader: t.preheader(next),
    locale,
    bodyContent,
    footerNote: t.footer,
  });
}
