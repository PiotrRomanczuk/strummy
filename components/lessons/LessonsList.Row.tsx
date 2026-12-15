import { getLocale, getTranslations } from 'next-intl/server';

import { DataListCell, DataListRow } from '@/components/shared/DataList';
import type { LessonRow } from '@/lib/services/lessons-queries';
import { lessonStatusLabel } from '@/lib/services/lessons-queries';

import { formatLessonClockShort, formatLessonDate } from './lesson-format.helpers';
import { dayCell, isOverdue } from './lessons-list-groups.helpers';
import {
  LessonRowDate,
  LessonRowSongs,
  LessonRowStatus,
  LessonRowTitle,
  PersonCell,
} from './LessonsList.RowCells';
import { buildHref, type LessonsListFilters } from './lessons-list.helpers';

type Props = {
  lesson: LessonRow;
  showStudentColumn: boolean;
  showTeacherColumn: boolean;
  template: string;
  filters: LessonsListFilters;
  now: Date;
};

/** One row of the lesson table (design v2, 1a). The row opens the detail panel. */
export const LessonRowItem = async ({
  lesson: l,
  showStudentColumn,
  showTeacherColumn,
  template,
  filters,
  now,
}: Props) => {
  const t = await getTranslations('Lessons');
  const locale = await getLocale();
  const isStudentView = !showStudentColumn;
  const title = l.title ?? t('untitledLesson');
  const isSelected = filters.selected === l.id;
  const overdue = isOverdue(l.status, l.scheduledAt, now);
  const date = dayCell(l.scheduledAt, now, locale);
  // The row link's accessible name has to identify the lesson on its own: the
  // list can hold several lessons with the same title, so the number and date
  // are what make it unambiguous to a screen reader and to a test.
  const rowLabel = `#${l.lessonNumber} ${title} — ${formatLessonDate(l.scheduledAt, locale)}`;
  const studentName = l.studentName ?? l.studentEmail ?? t('studentFallback');
  const teacherName = l.teacherName ?? l.teacherEmail ?? t('teacherFallback');
  const mobileMeta = [
    formatLessonDate(l.scheduledAt, locale),
    showStudentColumn ? studentName : teacherName,
  ].join(' · ');

  return (
    <DataListRow
      template={template}
      href={buildHref({ selected: isSelected ? undefined : l.id }, filters)}
      selected={isSelected}
      label={rowLabel}
      mobileMeta={mobileMeta}
    >
      <LessonRowDate {...date} todayLabel={t('dayToday')} />
      <LessonRowTitle number={l.lessonNumber} title={l.title} notes={l.notes} t={t} />
      {showStudentColumn && <PersonCell name={studentName} />}
      {showTeacherColumn && <PersonCell name={teacherName} />}
      <DataListCell>
        <LessonRowSongs count={l.songCount} statuses={l.songStatuses} t={t} />
      </DataListCell>
      <DataListCell mono>
        <span className="text-[var(--ink-2)]">{formatLessonClockShort(l.scheduledAt, locale)}</span>
        {l.durationMinutes != null && (
          <span className="text-[var(--ink-4)]">
            {' · '}
            {t('minutesUnit', { minutes: l.durationMinutes })}
          </span>
        )}
      </DataListCell>
      <LessonRowStatus
        status={l.status}
        label={lessonStatusLabel(l.status, t, l.scheduledAt, isStudentView)}
        isOverdue={overdue}
        isStudentView={isStudentView}
        confirmHref={`/dashboard/lessons/${l.id}`}
        confirmLabel={t('confirmAction')}
      />
    </DataListRow>
  );
};
