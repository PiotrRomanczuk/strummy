import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import type { DayLesson } from '@/lib/services/teacher-dashboard-queries';
import { cn } from '@/lib/utils';

import { StudentInitials } from '../../DashboardPrimitives';
import { formatClock, isCancelledStatus, levelLabel } from '../teacher-format.helpers';
import { TeacherDaySpineLessonSongs } from './TeacherDaySpineLesson.Songs';

type Props = {
  lesson: DayLesson;
  top: number;
  durationMinutes: number;
  hourPx: number;
  isNext: boolean;
};

/** `none`: the student has no account yet, so there is no practice to judge. */
const HEALTH_KEY = { ok: 'healthOk', atRisk: 'healthAtRisk', none: 'healthNoAccount' } as const;
const HEALTH_DOT = {
  ok: 'bg-[var(--success)]',
  atRisk: 'bg-[var(--danger)]',
  none: 'bg-[var(--ink-4)]',
} as const;

const endTimeIso = (startIso: string, durationMinutes: number): string => {
  const end = new Date(startIso);
  end.setMinutes(end.getMinutes() + durationMinutes);
  return end.toISOString();
};

/**
 * One lesson on the day's hour axis (design v2 `.d-b`). `top` and `height` are
 * the lesson's position and duration in pixels, the only runtime values here.
 * The next lesson is gold with "Przygotuj →"; a cancelled one is greyed out,
 * labelled and has no action.
 */
export const TeacherDaySpineLesson = async ({
  lesson,
  top,
  durationMinutes,
  hourPx,
  isNext,
}: Props) => {
  const [t, locale] = await Promise.all([getTranslations('TeacherHome'), getLocale()]);
  const isCancelled = isCancelledStatus(lesson.status);
  const height = Math.max(52, (durationMinutes / 60) * hourPx - 6);
  const studentDisplay = lesson.studentName ?? lesson.studentEmail ?? t('studentFallback');
  const endIso = endTimeIso(lesson.scheduledAt, durationMinutes);
  const health = lesson.isUnclaimed ? 'none' : lesson.isAtRisk ? 'atRisk' : 'ok';
  const healthText = t(HEALTH_KEY[health]);

  return (
    <Link
      prefetch={false}
      href={`/dashboard/lessons/${lesson.id}`}
      data-testid={isCancelled ? 'spine-lesson-cancelled' : 'spine-lesson'}
      style={{ top, height }}
      className={cn(
        'absolute left-1.5 right-0 z-[1] flex items-center gap-2.5 overflow-hidden rounded-lg border border-l-[3px] border-[var(--rule)] border-l-[var(--ink)] bg-[var(--paper)] px-2.5 py-1.5 text-[13px] text-[var(--ink)] no-underline',
        isNext && 'border-l-[var(--gold)] bg-[var(--gold-tint)]',
        isCancelled && 'border-l-[var(--ink-4)] opacity-55'
      )}
    >
      <StudentInitials
        name={lesson.studentName}
        email={lesson.studentEmail}
        color={lesson.studentColor}
        size={28}
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <b className="min-w-0 truncate font-semibold">{studentDisplay}</b>
          {isCancelled ? (
            <span className="shrink-0 text-[var(--ink-3)]">· {t('cancelled')}</span>
          ) : (
            <>
              <span
                aria-hidden="true"
                className={cn('size-2 shrink-0 rounded-full', HEALTH_DOT[health])}
              />
              <span className="shrink-0 truncate text-[var(--ink-3)]">
                {lesson.studentLevel ? `· ${levelLabel(t, lesson.studentLevel)}` : healthText}
              </span>
              <span className="sr-only">{healthText}</span>
            </>
          )}
        </div>
        <div className="truncate font-[family-name:var(--mono)] text-[11px] text-[var(--ink-3)]">
          {formatClock(lesson.scheduledAt, locale)}–{formatClock(endIso, locale)}
          <span className="max-sm:hidden">
            {' '}
            · {t('durationShort', { minutes: durationMinutes })}
          </span>
        </div>
      </div>
      {!isCancelled && <TeacherDaySpineLessonSongs songs={lesson.songs} />}
      {!isCancelled && (
        <span
          className={cn(
            'inline-flex h-8 shrink-0 items-center rounded-[7px] border px-3 text-[12.5px] font-medium max-sm:hidden',
            isNext
              ? 'border-transparent bg-[var(--ink)] text-[var(--paper)]'
              : 'border-transparent text-[var(--ink-3)]'
          )}
        >
          {isNext ? t('prep') : t('open')}
        </span>
      )}
    </Link>
  );
};
