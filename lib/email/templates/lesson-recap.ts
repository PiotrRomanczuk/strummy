/**
 * Lesson Recap Email Template
 *
 * Sent after a lesson is completed with summary, notes, and songs practiced.
 */

import {
  generateBaseEmailHtml,
  createKicker,
  createSectionHeading,
  createGreeting,
  createParagraph,
  createGuardianNotice,
  createCardSection,
  createDetailRow,
  createSubsectionHeading,
  createStatusBadge,
} from './base-template';
import { DEFAULT_LOCALE, type AppLocale } from '@/i18n/locales';
import { lessonRecap, songStage } from './i18n';

export interface LessonEmailData {
  studentName: string;
  lessonDate: string;
  lessonTitle?: string | null;
  notes?: string | null;
  /** The teacher's own message (post-lesson summary). Replaces greeting + intro; starts with its own greeting. */
  summary?: string | null;
  /** Links the student's button to the lesson page instead of the dashboard. */
  lessonId?: string | null;
  songs?: {
    id?: string;
    title: string;
    artist?: string | null;
    /** A stored stage code; anything else is shown as it is. */
    status: string;
    notes?: string | null;
  }[];
  locale?: AppLocale;
  /** Set when the email goes to a parent: the child the lesson is for. */
  guardianFor?: string;
}

function getStatusColor(status: string): 'success' | 'warning' | 'info' | 'default' {
  const lower = status.toLowerCase();
  if (lower === 'mastered' || lower === 'completed') return 'success';
  if (lower === 'in progress' || lower === 'learning') return 'warning';
  if (lower === 'new' || lower === 'assigned') return 'info';
  return 'default';
}

function renderSongsTable(
  songs: NonNullable<LessonEmailData['songs']>,
  baseUrl: string,
  locale: AppLocale
): string {
  const rows = songs
    .map(
      (song, index) => `
      <tr style="${index !== songs.length - 1 ? 'border-bottom: 1px solid #eceae4;' : ''}">
        <td style="padding: 14px 16px; font-family: Georgia, 'Times New Roman', Times, serif;">
          <div style="color: #201f1d; font-weight: 600; font-size: 15px;">
            ${
              song.id
                ? `<a href="${baseUrl}/dashboard/songs/${song.id}" style="color: #8a5f24; text-decoration: none;">${song.title}</a>`
                : song.title
            }
          </div>
          ${song.artist ? `<div style="color: #85806f; font-size: 14px; margin-top: 2px;">${song.artist}</div>` : ''}
          ${song.notes ? `<div style="color: #4f4b45; font-size: 13px; margin-top: 6px; font-style: italic;">${song.notes}</div>` : ''}
        </td>
        <td style="text-align: right; vertical-align: top; padding: 14px 16px; white-space: nowrap;">
          ${createStatusBadge(songStage[locale][song.status] ?? song.status, getStatusColor(song.status))}
        </td>
      </tr>`
    )
    .join('');

  return `
    <div style="margin-bottom: 24px;">
      ${createSubsectionHeading(lessonRecap[locale].songsPracticed)}
      <div style="border: 1px solid #e2dfda; border-radius: 4px; overflow: hidden;">
        <table style="width: 100%; border-collapse: collapse; background-color: #fdfcfa;" role="presentation">
          ${rows}
        </table>
      </div>
    </div>
  `;
}

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string
  );

/** The teacher's message as written: escaped, paragraphs and line breaks kept. */
function renderSummary(summary: string): string {
  return `<div style="color: #201f1d; line-height: 1.7; white-space: pre-wrap; font-size: 16px; font-family: Georgia, 'Times New Roman', Times, serif; margin-bottom: 24px;">${escapeHtml(summary.trim())}</div>`;
}

export function generateLessonRecapHtml(data: LessonEmailData): string {
  const {
    studentName,
    lessonDate,
    lessonTitle,
    notes,
    summary,
    lessonId,
    songs,
    locale = DEFAULT_LOCALE,
    guardianFor,
  } = data;
  const t = lessonRecap[locale];
  // A parent has no lesson pages; everything about the child is on the family dashboard.
  const lessonPath = lessonId && !guardianFor ? `/dashboard/lessons/${lessonId}` : null;

  let baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE ||
    'http://localhost:3000';
  if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1);

  const bodyContent = `
    ${createKicker(t.kicker)}
    ${createSectionHeading(t.heading)}
    ${guardianFor ? createGuardianNotice(guardianFor, locale) : ''}
    ${summary ? renderSummary(summary) : `${createGreeting(studentName, locale)}${createParagraph(t.intro(lessonDate))}`}

    ${lessonTitle ? createCardSection(createDetailRow(t.topic, lessonTitle)) : ''}

    ${
      notes
        ? `
      ${createSubsectionHeading(t.teacherNotes)}
      <div style="color: #4f4b45; line-height: 1.65; white-space: pre-wrap; background-color: #fdfcfa; border: 1px solid #e2dfda; padding: 16px 20px; border-radius: 4px; font-size: 15px; font-family: Georgia, 'Times New Roman', Times, serif; margin-bottom: 24px;">${notes}</div>
    `
        : ''
    }

    ${songs && songs.length > 0 ? renderSongsTable(songs, baseUrl, locale) : ''}
  `;

  return generateBaseEmailHtml({
    subject: t.subject(lessonDate),
    preheader: `${t.preheader(lessonDate)}${lessonTitle ? ` — ${lessonTitle}` : ''}`,
    bodyContent,
    locale,
    footerNote: t.footerNote,
    ctaButton: {
      text: lessonPath ? t.ctaLesson : t.cta,
      url: `${baseUrl}${lessonPath ?? '/dashboard'}`,
    },
  });
}
