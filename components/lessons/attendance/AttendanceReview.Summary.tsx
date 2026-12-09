import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';

import type { StudentAttendance } from './attendance.helpers';

type Props = {
  rows: StudentAttendance[];
  who: (row: StudentAttendance) => string;
};

const TH =
  'px-3 py-2 font-[family-name:var(--mono)] text-[10px] font-medium uppercase tracking-[.12em] text-[var(--ink-4)]';
const NUM = 'px-3 py-2 text-right font-[family-name:var(--mono)] tabular-nums';

/** Per-student counts for the month: held, not held, still to confirm. */
export async function AttendanceReviewSummary({ rows, who }: Props) {
  if (rows.length === 0) return null;
  const t = await getTranslations('Calendar');
  return (
    <div className="overflow-x-auto border-t border-[var(--rule)]">
      <table className="w-full border-collapse text-[13px] text-[var(--ink)]">
        <thead>
          <tr className="text-left">
            <th className={TH}>{t('attendanceStudentColumn')}</th>
            <th className={cn(TH, 'text-right')}>{t('attendanceHeldColumn')}</th>
            <th className={cn(TH, 'text-right')}>{t('attendanceNotHeldColumn')}</th>
            <th className={cn(TH, 'text-right')}>{t('attendanceAwaitingColumn')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.studentId}
              data-testid="attendance-summary-row"
              className="border-t border-[var(--rule-2)]"
            >
              <td className="px-3 py-2">
                <Link
                  href={`/dashboard/users/${row.studentId}`}
                  className="text-[var(--gold-ink)] no-underline hover:underline"
                >
                  {who(row)}
                </Link>
              </td>
              <td className={NUM}>{row.held}</td>
              <td className={NUM}>{row.notHeld}</td>
              <td className={cn(NUM, row.awaiting > 0 && 'text-[var(--gold-ink)]')}>
                {row.awaiting}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
