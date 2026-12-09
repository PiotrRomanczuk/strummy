import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { StatusBadge } from '@/components/shared/StatusBadge';
import type { AssignmentRow } from '@/lib/services/assignment-list-params';
import { assignmentStatusLabel } from '@/lib/services/assignments-queries';
import { cn } from '@/lib/utils';
import { getStatusEntry } from '@/lib/utils/status-dictionary';

import { AssignmentProgressBar } from '../AssignmentProgressBar';
import { assignmentProgressPct } from '../assignment-row.helpers';

/** "2 gru" in Polish, "Dec 2" in English: day + short month from the active locale. */
const DUE_STUDENT_FORMAT = { day: 'numeric', month: 'short' } as const;

/** Left rail of the student view (design v2 1b): "From your teacher" + one card per assignment. */
export const StudentAssignmentsList = async ({
  rows,
  selectedId,
}: {
  rows: AssignmentRow[];
  selectedId?: string;
}) => {
  const [t, format] = await Promise.all([getTranslations('Assignments'), getFormatter()]);
  const active = rows.filter(
    (r) => r.effectiveStatus !== 'completed' && r.effectiveStatus !== 'cancelled'
  ).length;

  return (
    <aside className="flex w-full flex-col gap-2.5 p-4 md:w-80 md:shrink-0 md:p-0">
      <div className="pb-2">
        <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.14em] text-[var(--ink-4)] uppercase">
          {t('listEyebrowStudent')}
        </div>
        <h1 className="mt-1 mb-1.5 font-[family-name:var(--serif)] text-[26px] font-normal tracking-[-0.02em]">
          {t('listPageTitle')}
        </h1>
        <div className="text-xs text-[var(--ink-3)]">
          {t('studentActiveCount', { count: active })}
        </div>
      </div>
      {rows.length === 0 && (
        <div className="border-t border-[var(--rule)] py-6 font-[family-name:var(--serif)] text-[var(--ink-4)] italic">
          {t('listEmptyStudent')}
        </div>
      )}
      {rows.map((r) => {
        const isOpen = r.id === selectedId;
        const isDone = r.effectiveStatus === 'completed';
        const due = r.dueDate
          ? `${t('previewDueLabel')} ${format.dateTime(new Date(r.dueDate), DUE_STUDENT_FORMAT)}`
          : '';
        return (
          <div
            key={r.id}
            className={cn(
              'relative rounded-xl border bg-[var(--card)] px-3.5 py-3',
              isOpen
                ? 'border-[var(--gold)] ring-2 ring-[var(--gold-tint)]'
                : 'border-[var(--rule)]',
              isDone && 'opacity-60'
            )}
          >
            <Link
              href={`/dashboard/assignments?selected=${r.id}`}
              aria-current={isOpen ? 'true' : undefined}
              className="block text-inherit no-underline"
            >
              <div className="flex items-center justify-between gap-2">
                <StatusBadge
                  status={r.effectiveStatus}
                  entry={getStatusEntry('assignment', r.effectiveStatus)}
                  labelMap={{ [r.effectiveStatus]: assignmentStatusLabel(r.effectiveStatus, t) }}
                />
                <span
                  className={cn(
                    'font-[family-name:var(--mono)] text-[11px]',
                    r.effectiveStatus === 'overdue'
                      ? 'text-[var(--danger)]'
                      : 'text-[var(--ink-4)]',
                    isDone && 'text-[var(--success)]'
                  )}
                >
                  {isDone ? '✓' : due}
                </span>
              </div>
              <div className="mt-2 truncate font-[family-name:var(--serif)] text-[17px]">
                {r.songTitle ?? r.title}
              </div>
              {!isDone && (
                <>
                  <div className="mt-1 truncate text-[13px] text-[var(--ink-3)]">
                    {r.description?.split('\n')[0] ?? ''}
                  </div>
                  <AssignmentProgressBar pct={assignmentProgressPct(r)} className="mt-2" />
                </>
              )}
            </Link>
            {/* Phone: no right-hand panel, so a tap opens the full page. */}
            <Link
              href={`/dashboard/assignments/${r.id}`}
              aria-label={r.songTitle ?? r.title}
              className="absolute inset-0 rounded-xl md:hidden"
            />
          </div>
        );
      })}
    </aside>
  );
};
