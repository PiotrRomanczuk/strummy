'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { NextLesson } from '@/lib/services/student-health-queries';

import { OV_LINK, OvCard } from './overview/StudentDetail.OverviewCard';
import { formatLessonWhen } from '../student-labels.helpers';

const DANGER_CARD =
  'border-[color-mix(in_srgb,var(--danger)_25%,var(--card))] bg-[color-mix(in_srgb,var(--danger)_10%,var(--card))]';

const Actions = ({
  lesson,
  href,
  isDanger,
}: {
  lesson: NextLesson;
  href: string;
  isDanger: boolean;
}) => {
  const t = useTranslations('Users');
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
      {lesson ? (
        <>
          <Button asChild size="sm">
            <Link href={`/dashboard/lessons/${lesson.id}`}>{t('detailNextLessonViewLink')}</Link>
          </Button>
          <Link href={href} className={OV_LINK}>
            {t('detailNextLessonScheduleLink')}
          </Link>
        </>
      ) : (
        <Button asChild size="sm" variant={isDanger ? 'destructive' : 'default'}>
          <Link href={href}>{t('detailRescheduleNow')}</Link>
        </Button>
      )}
    </div>
  );
};

/** "Next lesson": date and a way to open it, or "Not scheduled" with a nudge (red when the student is at risk). */
export const NextLessonCard = ({
  lesson,
  studentId,
  isAtRisk,
}: {
  lesson: NextLesson;
  studentId: string;
  isAtRisk: boolean;
}) => {
  const t = useTranslations('Users');
  const locale = useLocale();
  const isDanger = !lesson && isAtRisk;
  const newLessonHref = `/dashboard/lessons/new?studentId=${encodeURIComponent(studentId)}`;
  return (
    <OvCard testId="student-next-lesson" className={cn('p-[18px]', isDanger && DANGER_CARD)}>
      <div
        className={cn(
          'font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.14em]',
          isDanger ? 'text-[var(--danger)]' : 'text-[var(--gold-2)]'
        )}
      >
        {t('detailNextLessonTitle')}
      </div>
      <div
        className={cn(
          'mt-2 font-[family-name:var(--serif)] text-xl font-medium',
          isDanger ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
        )}
      >
        {lesson ? formatLessonWhen(lesson.scheduledAt, locale) : t('detailNotScheduled')}
      </div>
      {lesson?.title && <p className="text-[13px] text-[var(--ink-3)]">{lesson.title}</p>}
      <Actions lesson={lesson} href={newLessonHref} isDanger={isDanger} />
    </OvCard>
  );
};
