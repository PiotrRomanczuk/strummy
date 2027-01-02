import Link from 'next/link';
import { getFormatter, getTranslations } from 'next-intl/server';

import { StatusBadge } from '@/components/shared/StatusBadge';
import { DesignCard, DesignCardBody, DesignCardHeader } from '@/components/shared/DesignCard';
import { SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
import { getAssignmentDetail, getPracticeWeek } from '@/lib/services/assignment-detail-queries';
import { deriveEffectiveStatus } from '@/lib/services/assignment-list-params';
import { assignmentStatusLabel } from '@/lib/services/assignments-queries';
import { cn } from '@/lib/utils';
import { getStatusEntry } from '@/lib/utils/status-dictionary';

import { AssignmentSubmitPanel } from '../detail/AssignmentDetail.SubmitPanel';
import { StudentAssignmentPickOne } from './StudentAssignments.PickOne';
import { StudentChordChart } from './StudentAssignments.ChordChart';
import { StudentPracticeLog } from './StudentAssignments.PracticeLog';

/** "2 grudnia 2026" in Polish: the long date in the active locale. */
const DUE_LONG_FORMAT = { day: 'numeric', month: 'long', year: 'numeric' } as const;

type Props = {
  assignmentId: string;
  /** Set when the homework is open only by default; see AssignmentHandIn. */
  pinHref?: string;
};

/** Right side of the student view (design v2 1b): task, practice log and hand-in. */
export const StudentAssignmentPane = async ({ assignmentId, pinHref }: Props) => {
  const [t, format] = await Promise.all([getTranslations('Assignments'), getFormatter()]);
  const a = await getAssignmentDetail(assignmentId);
  if (!a) return <StudentAssignmentPickOne />;
  const status = deriveEffectiveStatus(a.dueDate, a.status);
  const days = await getPracticeWeek(a.studentId, a.song?.id ?? null);
  const dailyTarget = SHOW_ASSIGNMENT_EXTRAS ? a.dailyTargetMinutes : null;
  const due = a.dueDate
    ? `${t('previewDueLabel').toLowerCase()} ${format.dateTime(new Date(a.dueDate), DUE_LONG_FORMAT)}`
    : null;
  const meta = [
    a.teacherName ? t('studentAssignedBy', { name: a.teacherName }) : null,
    due,
    dailyTarget ? t('studentDailyTarget', { minutes: dailyTarget }) : null,
  ].filter(Boolean);

  return (
    <div className="min-w-0 flex-1 px-4 pt-2 pb-16 md:px-9 md:pt-7">
      <div className="mb-4">
        <div className="flex items-center justify-between gap-3">
          <StatusBadge
            status={status}
            entry={getStatusEntry('assignment', status)}
            labelMap={{ [status]: assignmentStatusLabel(status, t) }}
          />
          <Link
            href={`/dashboard/assignments/${a.id}`}
            className="text-xs text-[var(--ink-4)] no-underline"
          >
            {t('openFullPage')} →
          </Link>
        </div>
        <h2 className="mt-2.5 mb-1 font-[family-name:var(--serif)] text-[28px] font-normal tracking-[-0.02em] italic md:text-4xl">
          {a.song?.title ?? a.title}
        </h2>
        <div className="flex flex-wrap gap-x-3.5 font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
          {meta.map((m, i) => (
            <span
              key={i}
              className={cn(m === due && status === 'overdue' && 'text-[var(--danger)]')}
            >
              {i > 0 && <span className="mr-3.5">·</span>}
              {m}
            </span>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
        <div className="flex min-w-0 flex-col gap-4">
          <DesignCard>
            <DesignCardHeader eyebrow={t('studentTaskEyebrow')} title={t('studentTaskTitle')} />
            <DesignCardBody>
              <div className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--ink-2)]">
                {a.description ?? (
                  <span className="text-[var(--ink-4)] italic">{t('detailNoDescription')}</span>
                )}
              </div>
            </DesignCardBody>
          </DesignCard>
          <StudentPracticeLog days={days} dailyTarget={dailyTarget} />
          <DesignCard>
            <DesignCardHeader eyebrow={t('studentSubmitEyebrow')} title={t('studentSubmitTitle')} />
            <DesignCardBody>
              <AssignmentSubmitPanel
                assignment={a}
                canManage={false}
                canAct
                effectiveStatus={status}
                pinHref={pinHref}
              />
            </DesignCardBody>
          </DesignCard>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <StudentChordChart
            chordIds={a.chordDrill?.chord_ids ?? []}
            songChords={a.song?.chords ?? null}
          />
        </div>
      </div>
    </div>
  );
};
