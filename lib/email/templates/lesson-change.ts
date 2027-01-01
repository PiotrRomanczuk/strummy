/**
 * The mails that a lesson was cancelled or moved, from what the queue holds. A
 * moved one with `isRestored` takes place after all, at the time it was cancelled at.
 *
 * `lesson-change-mail.ts` queues exact times (`lessonAt`, `oldAt`, `newAt`) and
 * they are written out here, for each reader: a student and a parent may read
 * different languages. Ready texts (`lessonDate`, …) are shown as they are.
 */
import type { AppLocale } from '@/i18n/locales';
import { formatLongDate, formatTime } from '@/lib/email/recipient-dates';

import { generateLessonCancellationHtml } from './lesson-cancellation';
import { generateLessonRescheduledHtml } from './lesson-rescheduled-notification';
import { generateLessonRestoredHtml } from './lesson-restored';

type TemplateData = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function moment(at: unknown, date: unknown, time: unknown, locale: AppLocale) {
  const exact = new Date(text(at));
  if (Number.isNaN(exact.getTime())) return { date: text(date), time: text(time) };
  return { date: formatLongDate(exact, locale), time: formatTime(exact, locale) };
}

export function renderLessonChange(
  type: 'lesson_cancelled' | 'lesson_rescheduled',
  d: TemplateData,
  name: string,
  locale: AppLocale
): string {
  const reader = {
    studentName: text(d.studentName) || name,
    teacherName: text(d.teacherName),
    locale,
    guardianFor: text(d.guardianFor) || undefined,
  };
  if (type === 'lesson_cancelled') {
    const lesson = moment(d.lessonAt, d.lessonDate, d.lessonTime, locale);
    return generateLessonCancellationHtml({
      ...reader,
      lessonDate: lesson.date,
      lessonTime: lesson.time,
      reason: text(d.reason) || undefined,
      rescheduleLink: text(d.rescheduleLink) || undefined,
    });
  }
  const next = moment(d.newAt, d.newDate, d.newTime, locale);
  if (d.isRestored) {
    return generateLessonRestoredHtml({ ...reader, lessonDate: next.date, lessonTime: next.time });
  }
  const previous = moment(d.oldAt, d.oldDate, d.oldTime, locale);
  return generateLessonRescheduledHtml({
    ...reader,
    oldDate: previous.date,
    oldTime: previous.time,
    newDate: next.date,
    newTime: next.time,
  });
}
