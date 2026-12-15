import { useLocale, useTranslations } from 'next-intl';

import { DataList, DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatBillingDay, warsawToday } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type {
  StudentRow,
  StudentState,
} from '@/lib/services/billing/teacher-finance-views.helpers';
import type { StatusTone } from '@/lib/utils/status-dictionary';

import { studentHref } from './teacher-finance.helpers';
import { useMethodLabel } from './useMethodLabel';

type Props = { rows: StudentRow[] };

/** Student · balance · state · last payment. */
export const STUDENTS_TEMPLATE = 'minmax(0, 1.2fr) 100px 150px minmax(0, 1.6fr)';

const STATE_TONE: Record<StudentState, StatusTone> = {
  negative: 'danger',
  low: 'gold',
  ok: 'neutral',
};
const STATE_KEY = { negative: 'stateNegative', low: 'stateLow', ok: 'stateOk' } as const;

const signed = (balance: number) => (balance < 0 ? `−${Math.abs(balance)}` : String(balance));

/** Students as a `DataList`: columns on a computer, name + balance on a phone. */
export const TeacherFinanceStudentRows = ({ rows }: Props) => {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const methodLabel = useMethodLabel();

  const columns = [
    { label: t('colStudent') },
    { label: t('colBalance'), align: 'right' as const },
    { label: t('colState') },
    { label: t('colLastPayment') },
  ];
  const last = (row: StudentRow) => {
    const pay = row.lastPayment;
    if (!pay) return t('noPayment');
    const day = formatBillingDay(warsawToday(new Date(pay.paidAt)), locale);
    return `${day} · ${formatPln(pay.amountCents, locale)} · ${methodLabel(pay.method)}`;
  };

  return (
    <DataList columns={columns} template={STUDENTS_TEMPLATE} dense>
      {rows.map((row) => {
        const badge = <StatusBadge status={t(STATE_KEY[row.state])} tone={STATE_TONE[row.state]} />;
        return (
          <DataListRow
            key={row.studentId}
            template={STUDENTS_TEMPLATE}
            href={studentHref(row.studentId)}
            label={`${t('openStudent')}: ${row.studentName}`}
            mobileMeta={last(row)}
            mobileSplit
            dense
            mobileTrail={
              <span className="flex flex-col items-end gap-1 tabular-nums">
                <span className="text-lg font-medium">{signed(row.balance)}</span>
                {badge}
              </span>
            }
          >
            <DataListTitle>{row.studentName}</DataListTitle>
            <DataListCell align="right">
              <span className="tabular-nums">{signed(row.balance)}</span>
            </DataListCell>
            <DataListCell>{badge}</DataListCell>
            <DataListCell>{last(row)}</DataListCell>
          </DataListRow>
        );
      })}
    </DataList>
  );
};
