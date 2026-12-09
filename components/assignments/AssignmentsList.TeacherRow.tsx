import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { AssignmentRow } from '@/lib/services/assignment-list-params';
import { assignmentStatusLabel } from '@/lib/services/assignments-queries';
import { cn } from '@/lib/utils';
import { getStatusEntry } from '@/lib/utils/status-dictionary';

import { AssignmentProgressBar } from './AssignmentProgressBar';
import { DUE_SHORT_FORMAT, wholeDaysSince } from './assignment-dates.helpers';
import { assignmentProgressPct } from './assignment-row.helpers';

/** One design v2 row (1a): who · what, brief, progress, due, status; two lines on a phone. */
export const AssignmentTeacherRow = async ({ row }: { row: AssignmentRow }) => {
  const [t, format] = await Promise.all([getTranslations('Assignments'), getFormatter()]);
  const pct = assignmentProgressPct(row);
  const status = row.effectiveStatus;
  const due = row.dueDate
    ? `${t('previewDueLabel')} ${format.dateTime(new Date(row.dueDate), DUE_SHORT_FORMAT)}`
    : t('listNoDue');
  const firstName = (row.studentName ?? row.studentEmail ?? '').split(/\s+/)[0];
  const dueClass = cn(
    'font-[family-name:var(--mono)] text-xs',
    status === 'overdue' ? 'text-[var(--danger)]' : 'text-[var(--ink-3)]'
  );

  return (
    <Link
      href={`/dashboard/assignments/${row.id}`}
      className="ui-row grid min-h-11 grid-cols-[36px_1fr_auto] items-center gap-3.5 border-t border-[var(--rule)] px-4 py-3 text-inherit no-underline first:border-t-0 md:grid-cols-[36px_1fr_150px_86px_110px]"
      aria-label={`${firstName} · ${row.songTitle ?? row.title}`}
    >
      <StudentInitials
        name={row.studentName}
        email={row.studentEmail}
        color={row.studentColor}
        size={32}
      />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2 text-[13px]">
          <span className="shrink-0 font-medium">{firstName}</span>
          <span className="text-[var(--ink-4)]">·</span>
          <span className="truncate font-[family-name:var(--serif)] text-sm italic">
            {row.songTitle ?? row.title}
          </span>
        </div>
        <div className="hidden truncate text-xs text-[var(--ink-3)] md:block">
          {row.description?.split('\n')[0] || (row.songTitle ? row.title : '')}
        </div>
        <div className={cn(dueClass, 'md:hidden')}>{`${due} · ${pct}%`}</div>
      </div>
      <div className="hidden md:block">
        <AssignmentProgressBar pct={pct} />
        <div className="mt-1 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
          {`${pct}% · ${t('listRowUpdated', {
            when: t('listRowUpdatedAgo', { days: wholeDaysSince(row.updatedAt) }),
          })}`}
        </div>
      </div>
      <div className={cn(dueClass, 'hidden md:block')}>{due}</div>
      <StatusBadge
        status={status}
        entry={getStatusEntry('assignment', status)}
        labelMap={{ [status]: assignmentStatusLabel(status, t) }}
      />
    </Link>
  );
};
