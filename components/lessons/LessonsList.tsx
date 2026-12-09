import { getTranslations } from 'next-intl/server';

import { ListPagination } from '@/components/shared/ListPagination';
import type { LessonRow, LessonsBreakdown } from '@/lib/services/lessons-queries';

import { LessonsListEmpty } from './LessonsList.Empty';
import { LessonsListHeader } from './LessonsList.Header';
import { LessonsListMobile } from './LessonsList.Mobile';
import { LessonsListPanel } from './LessonsList.Panel';
import { LessonsListTable } from './LessonsList.Table';
import { currentTime } from './lessons-list-groups.helpers';
import { buildHref, type LessonsListFilters, type LessonsSort } from './lessons-list.helpers';

type Props = {
  lessons: LessonRow[];
  breakdown: LessonsBreakdown;
  canCreate: boolean;
  showStudentColumn: boolean;
  showTeacherColumn: boolean;
  activeStatuses: string[];
  activeSort: LessonsSort;
  activeYear?: number;
  /** True once a `sort=` param is present — renders a flat sorted table. */
  flat: boolean;
  /** 1-based current page. */
  activePage?: number;
  /** Total pages for the active filter; 1 hides the pager. */
  pageCount?: number;
  /** Years offered in the filter row. */
  years: number[];
  /** Lesson id shown in the slide-in detail panel, if any. */
  selected?: string;
};

/**
 * The lessons list shell (design v2, 1a-1e). Desktop: header, filters, table
 * grouped by week and, beside it, the panel of the selected lesson. Phones get
 * their own composition (`LessonsList.Mobile`); jsdom applies no media queries,
 * so both render in tests.
 */
export const LessonsList = async ({
  lessons,
  breakdown,
  canCreate,
  showStudentColumn,
  showTeacherColumn,
  activeStatuses,
  activeSort,
  activeYear,
  flat,
  years,
  activePage = 1,
  pageCount = 1,
  selected,
}: Props) => {
  const t = await getTranslations('Lessons');
  const now = currentTime();
  const filters: LessonsListFilters = {
    statuses: activeStatuses,
    sort: activeSort,
    year: activeYear,
    flat,
    page: activePage,
    selected,
  };
  const selectedLesson = selected ? (lessons.find((l) => l.id === selected) ?? null) : null;
  // `breakdown` covers every status; narrow it to the active chips so the header
  // reports what the filter actually matches, not just the rows that fit the cap.
  const matchingCount =
    activeStatuses.length > 0
      ? activeStatuses.reduce((sum, s) => sum + (breakdown.byStatus[s] ?? 0), 0)
      : breakdown.total;
  const pager = (
    <ListPagination
      page={activePage}
      totalPages={pageCount}
      hrefForPage={(p) => buildHref({ page: p }, filters)}
      labels={{
        prev: t('newer'),
        next: t('older'),
        status: t('pageOf', { page: activePage, count: pageCount }),
      }}
    />
  );

  return (
    <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-[1.4] text-[var(--ink)]">
      <div className="md:hidden">
        <LessonsListMobile
          lessons={lessons}
          count={matchingCount}
          canCreate={canCreate}
          showStudent={showStudentColumn}
          showTeacher={showTeacherColumn}
          filters={filters}
          years={years}
          now={now}
        />
        {lessons.length === 0 && <LessonsListEmpty canCreate={canCreate} filters={filters} />}
        {pager}
      </div>
      <div className="hidden md:block">
        <LessonsListHeader
          count={matchingCount}
          canCreate={canCreate}
          showStudentColumn={showStudentColumn}
          showTeacherColumn={showTeacherColumn}
          breakdown={breakdown}
          filters={filters}
          years={years}
        />
        <div className="flex items-start gap-5">
          <div className="min-w-0 flex-1">
            <LessonsListTable
              lessons={lessons}
              showStudentColumn={showStudentColumn}
              showTeacherColumn={showTeacherColumn}
              canCreate={canCreate}
              filters={filters}
              now={now}
            />
            {pager}
          </div>
          {selectedLesson && (
            <LessonsListPanel
              lesson={selectedLesson}
              filters={filters}
              showStudent={showStudentColumn}
              now={now}
            />
          )}
        </div>
      </div>
    </div>
  );
};
