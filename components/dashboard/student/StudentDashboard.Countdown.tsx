import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { formatLessonClockShort } from '@/components/lessons/lesson-format.helpers';
import { Button } from '@/components/ui/button';
import type { StudentHomeLesson } from '@/lib/services/student-home-queries';

import { countdownParts, dateLocaleFor, type WeekStripDay } from './student-home.helpers';
import { StudentWeekStrip } from './StudentDashboard.WeekStrip';

type Props = { lesson: StudentHomeLesson | null; week: WeekStripDay[]; now: Date };

const EYEBROW = 'font-[family-name:var(--mono)] text-[11px] tracking-[.16em] uppercase opacity-70';
// Design v2: a dark card in light mode, a gold-edged card in dark mode.
const HERO =
  'rounded-2xl bg-[var(--ink)] p-4 md:p-6 text-[var(--paper)] dark:border dark:border-[var(--gold)] dark:bg-card dark:text-[var(--ink)]';

/** "Next lesson" card: countdown, when and with whom, this week's practice, the CTA. */
export async function StudentCountdown({ lesson, week, now }: Props) {
  const [t, locale] = await Promise.all([getTranslations('StudentHome'), getLocale()]);

  if (!lesson) {
    return (
      <section className={HERO}>
        <div className={EYEBROW}>{t('nextLesson')}</div>
        <div className="mt-1 font-[family-name:var(--serif)] text-[22px]">
          {t('noLessonHeading')}
        </div>
        <div className="mt-1 text-[13px] opacity-80">{t('noLessonHint')}</div>
        <StudentWeekStrip week={week} />
      </section>
    );
  }

  const parts = countdownParts(lesson.scheduledAt, now);
  const countdown =
    parts.days > 0
      ? t('countdownDays', { days: parts.days, hours: parts.hours })
      : t('countdownHours', { hours: parts.hours, minutes: parts.minutes });
  const date = new Date(lesson.scheduledAt).toLocaleDateString(dateLocaleFor(locale), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const clock = formatLessonClockShort(lesson.scheduledAt, locale);
  const teacher = lesson.teacher.name ?? lesson.teacher.email ?? t('teacherFallback');
  const subject = encodeURIComponent(t('rescheduleSubject', { date: `${date} ${clock}` }));
  // The link only opens an email to the teacher; the date is not changed by the student.
  const reschedule = lesson.teacher.email && (
    <a
      href={`mailto:${lesson.teacher.email}?subject=${subject}`}
      className="underline opacity-70 hover:opacity-100"
    >
      {t('requestReschedule')}
    </a>
  );

  return (
    <section className={HERO}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className={EYEBROW}>{t('nextLesson')}</div>
          <div className="mt-1 font-[family-name:var(--serif)] text-[32px] leading-none md:text-[44px] tracking-[-0.02em]">
            {t('countdownIn')} {countdown}
          </div>
          <div className="mt-2 text-[14px] opacity-80">
            <Link
              href={`/dashboard/lessons/${lesson.id}`}
              className="underline-offset-2 hover:underline"
            >
              {date} · {clock}
            </Link>
            {lesson.durationMinutes
              ? ` · ${t('minutesLong', { minutes: lesson.durationMinutes })}`
              : ''}
            {` · ${t('with')} ${teacher}`}
          </div>
        </div>
        <Button
          asChild
          className="max-md:w-full bg-[var(--gold)] text-[var(--ink)] hover:bg-[var(--gold-2)] dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90"
        >
          <Link href="/dashboard/practice">{t('startPractice')}</Link>
        </Button>
      </div>
      <StudentWeekStrip week={week} action={reschedule} />
    </section>
  );
}
