import { getLocale, getTranslations } from 'next-intl/server';

import { DataList, type DataListColumn } from '@/components/shared/DataList';
import type { LessonRow } from '@/lib/services/lessons-queries';

import { LessonsListEmpty } from './LessonsList.Empty';
import { LessonRowItem } from './LessonsList.Row';
import { groupByWeek, weekRangeLabel, type WeekBucket } from './lessons-list-groups.helpers';
import { sortColumnLink, type LessonsListFilters } from './lessons-list.helpers';

type Props = {
  lessons: LessonRow[];
  showStudentColumn: boolean;
  showTeacherColumn: boolean;
  canCreate: boolean;
  filters: LessonsListFilters;
  now: Date;
};

/**
 * Grid template fed to DataList as the `--cols` custom property rather than a
 * Tailwind class: Tailwind's scanner only sees class names written literally in
 * source, so a template picked at runtime must not be a class.
 * Order: Date · Lesson · [Student] · [Teacher] · Songs · Time · Status.
 */
const columnTemplate = (showStudent: boolean, showTeacher: boolean): string =>
  `92px minmax(180px, 2.4fr) ${showStudent ? 'minmax(120px, 1.3fr) ' : ''}${
    showTeacher ? 'minmax(120px, 1.3fr) ' : ''
  }80px 130px minmax(170px, 1.4fr)`;

/**
 * Date, Lesson and Status are sortable — they map to real `lessons` columns.
 * Student and Teacher are not (the names live on a joined profile) and Songs
 * is a per-row count.
 */
const lessonColumns = (
  showStudent: boolean,
  showTeacher: boolean,
  filters: LessonsListFilters,
  t: (key: string) => string
): DataListColumn[] => [
  { label: t('colDate'), sort: sortColumnLink('date', filters) },
  { label: t('colLesson'), sort: sortColumnLink('title', filters) },
  ...(showStudent ? [{ label: t('colStudent') }] : []),
  ...(showTeacher ? [{ label: t('colTeacher') }] : []),
  { label: t('colSongs') },
  { label: t('colTime') },
  { label: t('colStatus'), sort: sortColumnLink('status', filters) },
];

const GroupHeading = ({ children }: { children: string }) => (
  <div
    role="presentation"
    className="border-b border-[var(--rule-2)] bg-[var(--paper)] px-5 py-2.5 font-[family-name:var(--mono)] text-[10.5px] font-medium uppercase tracking-[.12em] text-[var(--ink-4)]"
  >
    {children}
  </div>
);

/** Desktop table: rows cut into week groups while grouped, one flat run once a sort is active. */
export const LessonsListTable = async ({
  lessons,
  showStudentColumn,
  showTeacherColumn,
  canCreate,
  filters,
  now,
}: Props) => {
  const [t, locale] = await Promise.all([getTranslations('Lessons'), getLocale()]);
  const template = columnTemplate(showStudentColumn, showTeacherColumn);
  const groups = filters.flat ? [{ bucket: null, items: lessons }] : groupByWeek(lessons, now);
  const headings: Record<WeekBucket, string> = {
    upcoming: t('groupUpcoming'),
    thisWeek: t('groupThisWeek', { range: weekRangeLabel(now, locale) }),
    earlier: t('groupEarlier'),
  };

  return (
    <DataList
      columns={lessonColumns(showStudentColumn, showTeacherColumn, filters, t)}
      template={template}
      empty={<LessonsListEmpty canCreate={canCreate} filters={filters} />}
    >
      {lessons.length > 0
        ? groups.map((g) => (
            <section key={g.bucket ?? 'flat'}>
              {g.bucket && <GroupHeading>{headings[g.bucket]}</GroupHeading>}
              {g.items.map((l) => (
                <LessonRowItem
                  key={l.id}
                  lesson={l}
                  showStudentColumn={showStudentColumn}
                  showTeacherColumn={showTeacherColumn}
                  template={template}
                  filters={filters}
                  now={now}
                />
              ))}
            </section>
          ))
        : null}
    </DataList>
  );
};
