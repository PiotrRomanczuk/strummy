import { useLocale, useTranslations } from 'next-intl';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import { formatBillingDay } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type { IncomeRow } from '@/lib/services/billing/teacher-finance-views.helpers';

import { CARD } from './teacher-finance.styles';
import { useMethodLabel } from './useMethodLabel';

type Props = { rows: IncomeRow[] };

const TH =
  'px-5 py-3 text-left font-[var(--mono)] text-[11px] font-medium uppercase tracking-[.12em] text-[var(--ink-4)]';

/** Paid sales: a table on a computer, cards on a phone (design 4a / 4b). */
export const TeacherFinanceIncomeRows = ({ rows }: Props) => {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const methodLabel = useMethodLabel();
  const day = (row: IncomeRow) => formatBillingDay(row.day, locale);
  const amount = (row: IncomeRow) => formatPln(row.amountCents, locale);

  return (
    <>
      <section className={`${CARD} hidden md:block`}>
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-[var(--rule)]">
            <tr>
              <th className={TH}>{t('colPaidOn')}</th>
              <th className={TH}>{t('colStudent')}</th>
              <th className={TH}>{t('colSale')}</th>
              <th className={TH}>{t('colMethod')}</th>
              <th className={`${TH} text-right`}>{t('colAmount')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--rule-2)]">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-5 py-3 tabular-nums">{day(row)}</td>
                <td className="px-5 py-3 font-medium">{row.studentName}</td>
                <td className="px-5 py-3">{row.description}</td>
                <td className="px-5 py-3 text-[var(--ink-3)]">{methodLabel(row.method)}</td>
                <td className="px-5 py-3 text-right tabular-nums">{amount(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <ul className="m-0 flex list-none flex-col gap-3 p-0 md:hidden">
        {rows.map((row) => (
          <li key={row.id} className={`${CARD} flex items-start gap-3 px-4 py-3.5`}>
            <StudentInitials name={row.studentName} email={null} size={32} />
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-sm font-medium">{row.studentName}</p>
              <p className="m-0 text-[13px] text-[var(--ink-3)]">
                {day(row)} · {row.description} · {methodLabel(row.method)}
              </p>
            </div>
            <p className="m-0 text-sm font-medium tabular-nums">{amount(row)}</p>
          </li>
        ))}
      </ul>
    </>
  );
};
