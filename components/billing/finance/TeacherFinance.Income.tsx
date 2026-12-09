import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { formatPln } from '@/lib/services/billing/package-price';
import type { TeacherFinance } from '@/lib/services/billing/teacher-finance.helpers';
import { monthIncome, shiftMonth } from '@/lib/services/billing/teacher-finance-views.helpers';

import { TeacherFinanceCsvButton } from './TeacherFinance.CsvButton';
import { TeacherFinanceIncomeRows } from './TeacherFinance.IncomeRows';
import { monthLabel, tabHref } from './teacher-finance.helpers';
import { CARD, LINK_BTN } from './teacher-finance.styles';

type Props = { finance: TeacherFinance; month: string };

const ARROW = `${LINK_BTN} h-8 w-8 px-0`;

function MonthNav({ month, current }: { month: string; current: string }) {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const isCurrent = month >= current;
  const title = `${monthLabel(month, locale)} ${month.slice(0, 4)}`;

  return (
    <nav className="flex items-center gap-2" aria-label={t('incomeMonthLabel')}>
      <Link
        href={tabHref('income', undefined, shiftMonth(month, -1))}
        className={ARROW}
        aria-label={t('prevMonth')}
      >
        ‹
      </Link>
      <strong className="min-w-32 text-center font-medium capitalize">{title}</strong>
      {isCurrent ? (
        <span className={`${ARROW} opacity-40`} aria-disabled="true" aria-label={t('nextMonth')}>
          ›
        </span>
      ) : (
        <Link
          href={tabHref('income', undefined, shiftMonth(month, 1))}
          className={ARROW}
          aria-label={t('nextMonth')}
        >
          ›
        </Link>
      )}
    </nav>
  );
}

/** "Wpływy": the sales paid in one month, newest first, with a CSV of exactly those rows. */
export const TeacherFinanceIncome = ({ finance, month }: Props) => {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const { rows, totalCents } = monthIncome(finance.paid, month);

  return (
    <div className="flex flex-col gap-4" data-testid="finance-income">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthNav month={month} current={finance.inflowMonth} />
        <TeacherFinanceCsvButton rows={rows} month={month} />
      </div>

      <p className="m-0 text-sm text-[var(--ink-3)]">
        {t('incomeTotal')}:{' '}
        <strong className="font-medium tabular-nums text-[var(--ink)]">
          {formatPln(totalCents, locale)}
        </strong>{' '}
        · {t('incomeCount', { count: rows.length })}
      </p>

      {rows.length === 0 ? (
        <section className={CARD}>
          <EmptyState
            variant="table-cell"
            title={t('incomeEmptyTitle')}
            description={t('incomeEmptyText')}
          />
        </section>
      ) : (
        <TeacherFinanceIncomeRows rows={rows} />
      )}
    </div>
  );
};
