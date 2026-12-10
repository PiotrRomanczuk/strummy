import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import type { DayLesson } from '@/lib/services/teacher-dashboard-queries';

import { formatClock } from '../teacher-format.helpers';

type Translate = Awaited<ReturnType<typeof getTranslations>>;

const untilLabel = (iso: string, now: Date): string => {
  const m = Math.max(0, Math.round((Date.parse(iso) - now.getTime()) / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

/** Phone "Następna" card (design v2 1d): gold, the nearest lesson, one full-width action. */
export const NextLessonCard = ({
  lesson,
  endIso,
  now,
  t,
  locale,
}: {
  lesson: DayLesson;
  endIso: string;
  now: Date;
  t: Translate;
  locale: string;
}) => {
  const song = lesson.songs[0];
  const startsInFuture = Date.parse(lesson.scheduledAt) > now.getTime();
  return (
    <div className="rounded-[14px] border border-[var(--gold)] bg-[var(--gold-tint)] p-4">
      <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.14em] text-[var(--gold-ink)]">
        {startsInFuture ? t('nextIn', { time: untilLabel(lesson.scheduledAt, now) }) : t('nextNow')}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <StudentInitials
          name={lesson.studentName}
          email={lesson.studentEmail}
          color={lesson.studentColor}
          size={40}
        />
        <div className="min-w-0 flex-1">
          <b className="block truncate text-[15px] font-semibold">
            {lesson.studentName ?? lesson.studentEmail}
          </b>
          <div className="truncate font-[family-name:var(--mono)] text-[11px] text-[var(--ink-3)]">
            {formatClock(lesson.scheduledAt, locale)}–{formatClock(endIso, locale)}
            {song ? ` · ${song.songKey ? `${song.songKey} · ` : ''}${song.title}` : ''}
          </div>
        </div>
      </div>
      <Button asChild size="lg" className="mt-3 w-full">
        <Link prefetch={false} href={`/dashboard/lessons/${lesson.id}`}>
          {t('openLessonPrep')}
        </Link>
      </Button>
    </div>
  );
};
