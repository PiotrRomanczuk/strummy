import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import { formatBillingDay, warsawToday } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type {
  StudentRow,
  StudentState,
} from '@/lib/services/billing/teacher-finance-views.helpers';

import { studentHref } from './teacher-finance.helpers';
import { CARD, LINK_BTN, OVERDUE_BADGE } from './teacher-finance.styles';
import { useMethodLabel } from './useMethodLabel';

type Props = { rows: StudentRow[] };

const TH =
  'px-5 py-3 text-left font-[var(--mono)] text-[11px] font-medium uppercase tracking-[.12em] text-[var(--ink-4)]';

const STATE_STYLE: Record<StudentState, string> = {
  negative: OVERDUE_BADGE,
  low: 'inline-flex w-fit items-center rounded-full bg-[var(--gold-tint)] px-2 py-0.5 text-xs font-medium text-[var(--gold-2)]',
  ok: 'inline-flex w-fit items-center rounded-full bg-[var(--rule-2)] px-2 py-0.5 text-xs font-medium text-[var(--ink-3)]',
};
const STATE_KEY = { negative: 'stateNegative', low: 'stateLow', ok: 'stateOk' } as const;

const signed = (balance: number) => (balance < 0 ? `−${Math.abs(balance)}` : String(balance));

function useStudentText() {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const methodLabel = useMethodLabel();
  return {
    t,
    last: (row: StudentRow) => {
      const pay = row.lastPayment;
      if (!pay) return t('noPayment');
      const day = formatBillingDay(warsawToday(new Date(pay.paidAt)), locale);
      return `${day} · ${formatPln(pay.amountCents, locale)} · ${methodLabel(pay.method)}`;
    },
  };
}

/** Students: a table on a computer, cards on a phone (design 3a / 3b). */
export const TeacherFinanceStudentRows = ({ rows }: Props) => (
  <>
    <StudentTable rows={rows} />
    <StudentCards rows={rows} />
  </>
);

function Badge({ row }: { row: StudentRow }) {
  const t = useTranslations('TeacherFinance');
  return <span className={STATE_STYLE[row.state]}>{t(STATE_KEY[row.state])}</span>;
}

function StudentTable({ rows }: Props) {
  const { t, last } = useStudentText();
  return (
    <section className={`${CARD} hidden md:block`}>
      <table className="w-full border-collapse text-sm">
        <thead className="border-b border-[var(--rule)]">
          <tr>
            <th className={TH}>{t('colStudent')}</th>
            <th className={`${TH} text-right`}>{t('colBalance')}</th>
            <th className={TH}>{t('colState')}</th>
            <th className={TH}>{t('colLastPayment')}</th>
            <th className={TH}>
              <span className="sr-only">{t('openStudent')}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--rule-2)]">
          {rows.map((row) => (
            <tr key={row.studentId}>
              <td className="px-5 py-3 font-medium">{row.studentName}</td>
              <td className="px-5 py-3 text-right tabular-nums">{signed(row.balance)}</td>
              <td className="px-5 py-3">
                <Badge row={row} />
              </td>
              <td className="px-5 py-3 text-[var(--ink-3)]">{last(row)}</td>
              <td className="px-5 py-3 text-right">
                <Link href={studentHref(row.studentId)} className={LINK_BTN}>
                  {t('openStudent')}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function StudentCards({ rows }: Props) {
  const { t, last } = useStudentText();
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0 md:hidden">
      {rows.map((row) => (
        <li key={row.studentId} className={`${CARD} flex flex-col gap-2 px-4 py-3.5`}>
          <div className="flex items-start gap-3">
            <StudentInitials name={row.studentName} email={null} size={32} />
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-sm font-medium">{row.studentName}</p>
              <p className="m-0 text-[13px] text-[var(--ink-3)]">{last(row)}</p>
            </div>
            <p className="m-0 text-lg font-medium tabular-nums">{signed(row.balance)}</p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Badge row={row} />
            <Link href={studentHref(row.studentId)} className={`${LINK_BTN} ml-auto`}>
              {t('openStudent')}
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
