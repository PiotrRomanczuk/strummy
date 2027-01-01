import { getFormatter, getTranslations } from 'next-intl/server';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import { DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { AssignmentRow } from '@/lib/services/assignment-list-params';
import { assignmentStatusLabel } from '@/lib/services/assignments-queries';
import { cn } from '@/lib/utils';
import { getStatusEntry } from '@/lib/utils/status-dictionary';

import { AssignmentProgressBar } from './AssignmentProgressBar';
import { DUE_SHORT_FORMAT, wholeDaysSince } from './assignment-dates.helpers';
import { assignmentProgressPct } from './assignment-row.helpers';
import { TEACHER_TEMPLATE } from './assignments-list.constants';

/** One design v2 row (1a): who · what, progress, due, status; two lines on a phone. */
export const AssignmentTeacherRow = async ({ row }: { row: AssignmentRow }) => {
  const [t, format] = await Promise.all([getTranslations('Assignments'), getFormatter()]);
  const pct = assignmentProgressPct(row);
  const status = row.effectiveStatus;
  const due = row.dueDate
    ? `${t('previewDueLabel')} ${format.dateTime(new Date(row.dueDate), DUE_SHORT_FORMAT)}`
    : t('listNoDue');
  const firstName = (row.studentName ?? row.studentEmail ?? '').split(/\s+/)[0];
  const song = row.songTitle ?? row.title;
  const badge = (
    <StatusBadge
      status={status}
      entry={getStatusEntry('assignment', status)}
      labelMap={{ [status]: assignmentStatusLabel(status, t) }}
    />
  );

  return (
    <DataListRow
      template={TEACHER_TEMPLATE}
      href={`/dashboard/assignments/${row.id}`}
      label={`${firstName} · ${song}`}
      mobileSplit
      mobileMeta={
        <span className={cn(status === 'overdue' && 'text-destructive')}>{`${due} · ${pct}%`}</span>
      }
      mobileTrail={badge}
    >
      <DataListTitle>
        <span className="flex min-w-0 items-center gap-3">
          <StudentInitials
            name={row.studentName}
            email={row.studentEmail}
            color={row.studentColor}
            size={32}
          />
          <span className="min-w-0">
            <span className="block truncate">
              <span className="font-sans text-[13px] font-medium not-italic">{firstName}</span>
              <span className="text-[var(--ink-4)]"> · </span>
              {song}
            </span>
            <span className="block truncate font-sans text-xs text-[var(--ink-3)] not-italic max-md:hidden">
              {row.description?.split('\n')[0] || (row.songTitle ? row.title : '')}
            </span>
          </span>
        </span>
      </DataListTitle>
      <DataListCell>
        <AssignmentProgressBar pct={pct} label={t('listColProgress')} />
        <span className="mt-1 block font-mono text-[11px] text-[var(--ink-4)]">
          {`${pct}% · ${t('listRowUpdated', {
            when: t('listRowUpdatedAgo', { days: wholeDaysSince(row.updatedAt) }),
          })}`}
        </span>
      </DataListCell>
      <DataListCell mono>
        <span className={cn(status === 'overdue' && 'text-destructive')}>{due}</span>
      </DataListCell>
      <DataListCell>{badge}</DataListCell>
    </DataListRow>
  );
};
