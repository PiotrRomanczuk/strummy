import { getFormatter, getTranslations } from 'next-intl/server';

import { DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { AssignmentRow } from '@/lib/services/assignment-list-params';
import { assignmentStatusLabel } from '@/lib/services/assignments-queries';
import { cn } from '@/lib/utils';
import { getStatusEntry } from '@/lib/utils/status-dictionary';

import { AssignmentProgressBar } from '../AssignmentProgressBar';
import { studentHomeworkHref } from '../assignment-href.helpers';
import { assignmentProgressPct } from '../assignment-row.helpers';
import { STUDENT_TEMPLATE } from '../assignments-list.constants';

/** "2 gru" in Polish, "Dec 2" in English: day + short month from the active locale. */
const DUE_STUDENT_FORMAT = { day: 'numeric', month: 'short' } as const;

/**
 * One row of the student rail (design v2 1b). A click opens the assignment in
 * the right-hand pane; a phone has no pane, so there it opens the full page.
 */
export const StudentAssignmentRow = async ({
  row,
  isOpen,
  page,
}: {
  row: AssignmentRow;
  isOpen: boolean;
  /** The page of the list this row is on; opening it keeps that page. */
  page: number;
}) => {
  const [t, format] = await Promise.all([getTranslations('Assignments'), getFormatter()]);
  const status = row.effectiveStatus;
  const isDone = status === 'completed';
  const name = row.songTitle ?? row.title;
  const due = row.dueDate
    ? `${t('previewDueLabel')} ${format.dateTime(new Date(row.dueDate), DUE_STUDENT_FORMAT)}`
    : '';
  const trail = (
    <span className="flex flex-col items-end gap-1">
      <StatusBadge
        status={status}
        entry={getStatusEntry('assignment', status)}
        labelMap={{ [status]: assignmentStatusLabel(status, t) }}
      />
      <span
        className={cn(
          'font-mono text-[11px]',
          status === 'overdue' ? 'text-destructive' : 'text-[var(--ink-4)]',
          isDone && 'text-[var(--success)]'
        )}
      >
        {isDone ? '✓' : due}
      </span>
    </span>
  );

  return (
    <DataListRow
      template={STUDENT_TEMPLATE}
      href={studentHomeworkHref({ page, selected: row.id })}
      mobileHref={`/dashboard/assignments/${row.id}`}
      label={name}
      selected={isOpen}
      mobileSplit
      mobileTrail={trail}
    >
      <DataListTitle>
        <span className={cn('block', isDone && 'opacity-60')}>
          <span className="block truncate">{name}</span>
          {!isDone && (
            <>
              <span className="block truncate font-sans text-[13px] text-[var(--ink-3)] not-italic">
                {row.description?.split('\n')[0] ?? ''}
              </span>
              <AssignmentProgressBar
                pct={assignmentProgressPct(row)}
                label={t('listColProgress')}
                className="mt-2"
              />
            </>
          )}
        </span>
      </DataListTitle>
      <DataListCell align="right">{trail}</DataListCell>
    </DataListRow>
  );
};
