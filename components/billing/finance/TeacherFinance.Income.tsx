import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { formatPln } from '@/lib/services/billing/package-price';
import type { TeacherFinance } from '@/lib/services/billing/teacher-finance.helpers';
import { monthIncome, shiftMonth } from '@/lib/services/billing/teacher-finance-views.helpers';

import { TeacherFinanceCsvButton } from './TeacherFinance.CsvButton';
import { TeacherFinanceIncomeRows } from './TeacherFinance.IncomeRows';
import { monthLabel, tabHref } from './teacher-finance.helpers';

type Props = { finance: TeacherFinance; month: string };

function MonthNav({ month, current }: { month: string; current: string }) {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const isCurrent = month >= current;
  const title = `${monthLabel(month, locale)} ${month.slice(0, 4)}`;

  return (
    <nav className="flex items-center gap-2" aria-label={t('incomeMonthLabel')}>
      <Button asChild variant="outline" size="icon-sm">
        <Link
          href={tabHref('income', undefined, shiftMonth(month, -1))}
          aria-label={t('prevMonth')}
        >
          ‹
        </Link>
      </Button>
      <strong className="min-w-32 text-center font-medium capitalize">{title}</strong>
      {isCurrent ? (
        <Button
          variant="outline"
          size="icon-sm"
          disabled
          aria-disabled="true"
          aria-label={t('nextMonth')}
        >
          ›
        </Button>
      ) : (
        <Button asChild variant="outline" size="icon-sm">
          <Link
            href={tabHref('income', undefined, shiftMonth(month, 1))}
            aria-label={t('nextMonth')}
          >
            ›
          </Link>
        </Button>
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
        <EmptyState
          variant="card"
          title={t('incomeEmptyTitle')}
          description={t('incomeEmptyText')}
        />
      ) : (
        <TeacherFinanceIncomeRows rows={rows} />
      )}
    </div>
  );
};
