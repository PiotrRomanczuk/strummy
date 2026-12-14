'use client';

import { useLocale, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { StudentRecentLesson } from '@/lib/services/student-detail-queries';
import type { PracticeSessionRow } from '@/lib/services/student-health-queries';

import { OvCard, OvCardHead, OvRow } from './overview/StudentDetail.OverviewCard';
import { relativeDaysLabel } from '../student-labels.helpers';

type Tone = 'gold' | 'success' | 'danger';
type Item = { at: string; tone: Tone; title: string; sub: string };

const DOT: Record<Tone, string> = {
  gold: 'bg-[var(--gold)]',
  success: 'bg-[var(--success)]',
  danger: 'bg-[var(--danger)]',
};

type Translate = ReturnType<typeof useTranslations>;

const recentItems = (
  t: Translate,
  sessions: PracticeSessionRow[],
  lessons: StudentRecentLesson[],
  now: number
): Item[] =>
  [
    ...sessions.map((s) => ({
      at: s.createdAt,
      tone: 'gold' as const,
      title: t('detailActivityPractice', { minutes: s.durationMinutes }),
      sub: s.songTitle ?? s.notes ?? '',
    })),
    ...lessons
      .filter((l) => Date.parse(l.scheduledAt) < now)
      .map((l) => {
        const isDone = l.status.toLowerCase() === 'completed';
        return {
          at: l.scheduledAt,
          tone: isDone ? ('success' as const) : ('danger' as const),
          title: isDone ? t('detailActivityLessonDone') : t('detailActivityLessonMissed'),
          sub: l.title ?? '',
        };
      }),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 4);

/** "Recent activity": practice sessions and past lessons, newest first, four at most. */
export const StudentActivity = ({
  sessions,
  lessons,
  now,
}: {
  sessions: PracticeSessionRow[];
  lessons: StudentRecentLesson[];
  now: number;
}) => {
  const t = useTranslations('Users');
  const locale = useLocale();
  const items = recentItems(t, sessions, lessons, now);

  return (
    <OvCard>
      <OvCardHead title={t('detailRecentActivity')} />
      {items.length === 0 && (
        <p className="px-[18px] py-4 text-[13.5px] italic text-[var(--ink-4)]">
          {t('detailActivityEmpty')}
        </p>
      )}
      {items.map((a) => (
        <OvRow key={`${a.at}-${a.title}`}>
          <span
            className={cn('size-[7px] shrink-0 rounded-full', DOT[a.tone])}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div>{a.title}</div>
            {a.sub && <div className="truncate text-[13px] text-[var(--ink-4)]">{a.sub}</div>}
          </div>
          <span className="shrink-0 text-[13px] text-[var(--ink-4)]">
            {relativeDaysLabel(a.at, locale)}
          </span>
        </OvRow>
      ))}
    </OvCard>
  );
};
