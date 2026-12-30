import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import type { LessonRow } from '@/lib/services/lessons-queries';

import { AttendanceReviewActions } from './AttendanceReview.Actions';
import { AttendanceReviewSummary } from './AttendanceReview.Summary';
import { isAwaitingConfirmation, summariseAttendance } from './attendance.helpers';

type Props = {
  /** Lessons of the month on screen. */
  lessons: LessonRow[];
  /** First day of that month — only its lessons count, not the grid's spill-over days. */
  month: Date;
  now: Date;
  /** The viewer runs billing, so a missed lesson can be counted. */
  canCount: boolean;
};

const isInMonth = (lesson: LessonRow, month: Date): boolean => {
  const at = new Date(lesson.scheduledAt);
  return at.getFullYear() === month.getFullYear() && at.getMonth() === month.getMonth();
};

/**
 * Teacher's month review under the calendar: past lessons that still need an
 * answer, then how many lessons each student actually had. The counts are what
 * the lesson-package balance will be built on, so nothing here is inferred —
 * a lesson is "held" only because the teacher said so.
 */
export async function AttendanceReview({ lessons, month, now, canCount }: Props) {
  const [t, locale] = await Promise.all([getTranslations('Calendar'), getLocale()]);
  const monthLessons = lessons.filter((l) => isInMonth(l, month));
  const awaiting = monthLessons.filter((l) => isAwaitingConfirmation(l, now));
  const summary = summariseAttendance(monthLessons, now);
  const dateLocale = locale.startsWith('en') ? 'en-US' : locale;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(dateLocale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  const who = (l: { studentName: string | null; studentEmail: string | null }) =>
    l.studentName ?? l.studentEmail ?? t('lessonFallback');
  const labels = {
    held: t('attendanceHeld'),
    notHeld: t('attendanceNotHeld'),
    ...(canCount ? { notHeldBillable: t('attendanceNotHeldBillable') } : {}),
    failed: t('attendanceFailed'),
    ended: t('attendanceEnded'),
  };

  return (
    <section
      className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]"
      data-testid="attendance-review"
    >
      <div className="px-4 py-3.5">
        <h2 className="m-0 text-[15px] font-semibold text-[var(--ink)]">{t('attendanceTitle')}</h2>
        <p className="m-0 mt-0.5 text-[13px] text-[var(--ink-3)]">{t('attendanceSubtitle')}</p>
      </div>

      {awaiting.length === 0 ? (
        <p className="m-0 border-t border-[var(--rule-2)] px-4 py-3.5 text-[13px] text-[var(--ink-3)]">
          <span aria-hidden="true">✓ </span>
          {t('attendanceNothingAwaiting')}
        </p>
      ) : (
        <ul className="m-0 list-none p-0">
          {awaiting.map((l) => (
            <li
              key={l.id}
              data-testid="attendance-awaiting-row"
              className="flex flex-col gap-2.5 border-t border-[var(--rule-2)] px-4 py-3"
            >
              <Link
                href={`/dashboard/lessons/${l.id}`}
                className="min-w-0 text-[var(--ink)] no-underline"
              >
                <b className="block truncate text-[13.5px] font-semibold">{who(l)}</b>
                <span className="block font-[family-name:var(--mono)] text-xs text-[var(--ink-3)]">
                  {when(l.scheduledAt)}
                </span>
              </Link>
              <AttendanceReviewActions lessonId={l.id} labels={labels} />
            </li>
          ))}
        </ul>
      )}

      <AttendanceReviewSummary rows={summary} who={who} />
    </section>
  );
}
