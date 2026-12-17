import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import type { LessonsBreakdown } from '@/lib/services/lessons-queries';

import { EYEBROW_CLASS, LessonsFilterBar } from './LessonsList.Filters';
import type { LessonsListFilters } from './lessons-list.helpers';

type Props = {
  /** Every lesson matching the active filters — not just the rows on screen. */
  count: number;
  canCreate: boolean;
  showStudentColumn: boolean;
  showTeacherColumn: boolean;
  breakdown: LessonsBreakdown;
  filters: LessonsListFilters;
  years: number[];
};

const eyebrow = (showTeacher: boolean, showStudent: boolean, t: (key: string) => string): string =>
  showTeacher && showStudent
    ? t('eyebrowAll')
    : showStudent
      ? t('eyebrowTeaching')
      : t('eyebrowYours');

/** Eyebrow by role, H1, count line and (staff only) the two create actions. */
// The subtitle names the sort actually applied (#3749: a title sort said
// "newest first").
const SORT_LABEL_KEYS: Record<string, string> = {
  newest: 'sortedByNewest',
  oldest: 'sortedByOldest',
  title_asc: 'sortedByTitleAsc',
  title_desc: 'sortedByTitleDesc',
  status_asc: 'sortedByStatusAsc',
  status_desc: 'sortedByStatusDesc',
};

export const LessonsListHeader = async ({
  count,
  canCreate,
  showStudentColumn,
  showTeacherColumn,
  breakdown,
  filters,
  years,
}: Props) => {
  const t = await getTranslations('Lessons');
  const noun = count === 1 ? t('summaryLesson') : t('summaryLessons');
  const mode = t(SORT_LABEL_KEYS[filters.sort ?? 'newest'] ?? 'sortedByNewest');

  return (
    <div className="mb-4 flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className={EYEBROW_CLASS}>{eyebrow(showTeacherColumn, showStudentColumn, t)}</div>
          <h1 className="m-0 mt-1 font-[family-name:var(--serif)] text-[34px] font-normal tracking-[-0.02em] text-[var(--ink)]">
            {t('title')}
          </h1>
          {/* `count` is the full filtered total; the pager reports "Page X of Y". */}
          <div className="mt-1.5 text-[13px] text-[var(--ink-3)]">{`${count} ${noun} · ${mode}`}</div>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <Button asChild variant="secondary">
              <Link prefetch={false} href="/dashboard/lessons/new?repeat=weekly">
                {t('recurring')}
              </Link>
            </Button>
            <Button asChild>
              <Link prefetch={false} href="/dashboard/lessons/new">
                {t('newLessonShort')}
              </Link>
            </Button>
          </div>
        )}
      </div>
      <LessonsFilterBar breakdown={breakdown} filters={filters} years={years} />
    </div>
  );
};
