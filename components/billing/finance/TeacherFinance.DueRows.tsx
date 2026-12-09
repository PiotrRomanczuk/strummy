import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import { formatBillingDay } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type { DueSale } from '@/lib/services/billing/teacher-finance.helpers';

import { studentHref, warsawDay } from './teacher-finance.helpers';
import { CARD, LINK_BTN, OVERDUE_BADGE } from './teacher-finance.styles';

type Props = { rows: DueSale[] };

const TH =
  'px-5 py-3 text-left font-[var(--mono)] text-[11px] font-medium uppercase tracking-[.12em] text-[var(--ink-4)]';

function useDueText() {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  return {
    t,
    amount: (row: DueSale) => formatPln(row.amountCents, locale),
    sold: (row: DueSale) => t('soldOn', { date: warsawDay(row.createdAt, locale) }),
    due: (row: DueSale) => (row.dueOn ? formatBillingDay(row.dueOn, locale) : t('noDeadline')),
  };
}

function Overdue({ row }: { row: DueSale }) {
  const t = useTranslations('TeacherFinance');
  if (!row.isOverdue) return null;
  return <span className={OVERDUE_BADGE}>{t('daysOverdue', { days: row.daysOverdue })}</span>;
}

/** Unpaid sales: a table on a computer, cards on a phone (design 2a / 2c). */
export const TeacherFinanceDueRows = ({ rows }: Props) => {
  const { t, amount, sold, due } = useDueText();

  return (
    <>
      <section className={`${CARD} hidden md:block`}>
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-[var(--rule)]">
            <tr>
              <th className={TH}>{t('colStudent')}</th>
              <th className={TH}>{t('colSale')}</th>
              <th className={`${TH} text-right`}>{t('colAmount')}</th>
              <th className={TH}>{t('colDue')}</th>
              <th className={TH}>
                <span className="sr-only">{t('openStudent')}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--rule-2)]">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-5 py-3 font-medium">{row.studentName}</td>
                <td className="px-5 py-3">
                  <span className="block">{row.description}</span>
                  <span className="block text-xs text-[var(--ink-4)]">{sold(row)}</span>
                </td>
                <td className="px-5 py-3 text-right tabular-nums">{amount(row)}</td>
                <td className="px-5 py-3">
                  <span className="mr-2">{due(row)}</span>
                  <Overdue row={row} />
                </td>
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

      <ul className="m-0 flex list-none flex-col gap-3 p-0 md:hidden">
        {rows.map((row) => (
          <li key={row.id} className={`${CARD} flex flex-col gap-2 px-4 py-3.5`}>
            <div className="flex items-start gap-3">
              <StudentInitials name={row.studentName} email={null} size={32} />
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-sm font-medium">{row.studentName}</p>
                <p className="m-0 text-[13px] text-[var(--ink-3)]">
                  {row.description} · {due(row)}
                </p>
              </div>
              <p className="m-0 text-sm font-medium tabular-nums">{amount(row)}</p>
            </div>
            <div className="flex items-center justify-between gap-3">
              <Overdue row={row} />
              <Link href={studentHref(row.studentId)} className={`${LINK_BTN} ml-auto`}>
                {t('openStudent')}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
};
