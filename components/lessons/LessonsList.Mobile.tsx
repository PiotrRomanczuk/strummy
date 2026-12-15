import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import type { LessonRow } from '@/lib/services/lessons-queries';
import { cn } from '@/lib/utils';

import { LessonMobileCard } from './LessonsList.Mobile.Card';
import { EYEBROW_CLASS } from './LessonsList.Filters';
import { dayHeading, groupByDay } from './lessons-list-days.helpers';
import { dayCell } from './lessons-list-groups.helpers';
import { buildHref, type LessonsListFilters } from './lessons-list.helpers';

type Props = {
  lessons: LessonRow[];
  count: number;
  canCreate: boolean;
  showStudent: boolean;
  showTeacher: boolean;
  filters: LessonsListFilters;
  years: number[];
  now: Date;
};

const PILLS = [
  ['all', 'filterAll'],
  ['scheduled', 'statusScheduled'],
  ['in_progress', 'statusInProgress'],
  ['completed', 'statusCompleted'],
  ['cancelled', 'statusCancelled'],
] as const;

const MENU_ITEM =
  'flex min-h-11 items-center rounded-md px-3 text-[13.5px] text-[var(--ink-2)] no-underline hover:bg-[var(--rule-2)]';

/** Phone list (design v2, 1d): title + "+ Nowa", ⋯ menu, status chips, day groups of cards. */
export async function LessonsListMobile({
  lessons,
  count,
  canCreate,
  showStudent,
  showTeacher,
  filters,
  years,
  now,
}: Props) {
  const [t, locale] = await Promise.all([getTranslations('Lessons'), getLocale()]);
  const active = filters.statuses.length === 1 ? filters.statuses[0] : 'all';
  const eyebrow =
    showStudent && showTeacher
      ? t('eyebrowAll')
      : showStudent
        ? t('eyebrowTeaching')
        : t('eyebrowYours');
  const nextSort = filters.sort === 'oldest' ? 'newest' : 'oldest';

  return (
    <div className="pb-2">
      <div className="flex items-end justify-between gap-2 px-1 pb-3">
        <div className="min-w-0">
          <div className={EYEBROW_CLASS}>{eyebrow}</div>
          <h1 className="m-0 font-[family-name:var(--serif)] text-[26px] font-normal tracking-[-0.02em]">
            {t('title')}
          </h1>
          <div className="text-[13px] text-[var(--ink-3)]">
            {count} {count === 1 ? t('summaryLesson') : t('summaryLessons')}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <details className="relative">
            <summary
              aria-label={t('moreMenu')}
              className="grid size-11 cursor-pointer list-none place-items-center rounded-lg border border-[var(--rule)] bg-[var(--card)] text-[16px] text-[var(--ink-3)] [&::-webkit-details-marker]:hidden"
            >
              ⋯
            </summary>
            <div className="absolute right-0 z-10 mt-1 w-56 rounded-[10px] border border-[var(--rule)] bg-[var(--card)] p-1.5 shadow-[var(--shadow-sm)]">
              <div className={cn(EYEBROW_CLASS, 'px-3 pb-1 pt-1.5')}>{t('filterYear')}</div>
              {[undefined, ...years].map((y) => (
                <Link
                  key={y ?? 'all'}
                  prefetch={false}
                  href={buildHref({ year: y }, filters)}
                  aria-current={filters.year === y ? 'true' : undefined}
                  className={cn(MENU_ITEM, filters.year === y && 'font-semibold')}
                >
                  {y ?? t('filterAll')}
                </Link>
              ))}
              <Link
                prefetch={false}
                href={buildHref({ sort: nextSort, flat: true }, filters)}
                className={cn(MENU_ITEM, 'mt-1 border-t border-[var(--rule-2)]')}
              >
                {filters.sort === 'oldest' ? t('sortOldestFirst') : t('sortNewestFirst')}
              </Link>
              {canCreate && (
                <Link
                  prefetch={false}
                  href="/dashboard/lessons/new?repeat=weekly"
                  className={MENU_ITEM}
                >
                  {t('recurring')}
                </Link>
              )}
            </div>
          </details>
          {canCreate && (
            <Button asChild size="sm" className="max-md:min-h-11">
              <Link prefetch={false} href="/dashboard/lessons/new">
                {t('newShort')}
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto px-1 pb-3 [scrollbar-width:none]">
        {PILLS.map(([key, label]) => {
          const isActive = active === key;
          return (
            <Link
              prefetch={false}
              key={key}
              href={buildHref({ statuses: key === 'all' ? [] : [key] }, filters)}
              aria-current={isActive ? 'true' : undefined}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center rounded-full border px-3.5 text-[12.5px] no-underline',
                isActive
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                  : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)]'
              )}
            >
              {t(label)}
            </Link>
          );
        })}
      </div>

      {groupByDay(lessons).map((g) => {
        const { isToday } = dayCell(g.iso, now, locale);
        const heading = dayHeading(g.iso, locale);
        return (
          <section key={g.key} className="mb-3.5">
            <h2 className={cn(EYEBROW_CLASS, 'm-0 px-1 py-2 font-medium')}>
              {isToday ? `${t('dayTodayCap')} · ${heading}` : heading}
            </h2>
            <div className="overflow-hidden rounded-[10px] border border-[var(--rule)] bg-[var(--card)]">
              {g.items.map((l) => (
                <LessonMobileCard
                  key={l.id}
                  lesson={l}
                  showStudent={showStudent}
                  locale={locale}
                  now={now}
                  t={t}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
