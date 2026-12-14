import { getTranslations } from 'next-intl/server';

import { DataList, DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';

import type { StudentAttendance } from './attendance.helpers';

type Props = {
  rows: StudentAttendance[];
  who: (row: StudentAttendance) => string;
};

const TEMPLATE = 'minmax(0, 1fr) 32px 40px 48px';

/** Per-student counts for the month: held, not held, still to confirm. */
export async function AttendanceReviewSummary({ rows, who }: Props) {
  if (rows.length === 0) return null;
  const t = await getTranslations('Calendar');
  const columns = [
    { label: t('attendanceStudentColumn') },
    { label: t('attendanceHeldColumn'), align: 'right' as const },
    { label: t('attendanceNotHeldColumn'), align: 'right' as const },
    { label: t('attendanceAwaitingColumn'), align: 'right' as const },
  ];
  return (
    <DataList columns={columns} template={TEMPLATE} dense>
      {rows.map((row) => (
        <DataListRow
          key={row.studentId}
          template={TEMPLATE}
          href={`/dashboard/users/${row.studentId}`}
          label={who(row)}
          dense
          mobileMeta={`${t('attendanceHeldColumn')}: ${row.held} · ${t('attendanceNotHeldColumn')}: ${row.notHeld} · ${t('attendanceAwaitingColumn')}: ${row.awaiting}`}
        >
          <DataListTitle>{who(row)}</DataListTitle>
          <DataListCell align="right" mono>
            {row.held}
          </DataListCell>
          <DataListCell align="right" mono>
            {row.notHeld}
          </DataListCell>
          <DataListCell align="right" mono>
            {row.awaiting}
          </DataListCell>
        </DataListRow>
      ))}
    </DataList>
  );
}
