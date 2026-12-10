import { useLocale, useTranslations } from 'next-intl';

import { formatPln } from '@/lib/services/billing/package-price';
import { previousMonth, type TeacherFinance } from '@/lib/services/billing/teacher-finance.helpers';

import { monthLabel } from './teacher-finance.helpers';
import { CARD, EYEBROW } from './teacher-finance.styles';

type Props = { finance: TeacherFinance };

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className={`${CARD} px-5 py-4`}>
      <p className={`m-0 ${EYEBROW}`}>{label}</p>
      <p className="m-0 mt-1 font-[var(--serif)] text-[28px] leading-tight tracking-tight text-[var(--ink)] tabular-nums">
        {value}
      </p>
      <p className="m-0 mt-1 text-[13px] text-[var(--ink-3)]">{sub}</p>
    </div>
  );
}

/** The four figures of the summary: income this month, amounts due, overdue, lessons running out. */
export const TeacherFinanceStats = ({ finance }: Props) => {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const negative = finance.ending.filter((row) => row.balance < 0).length;

  return (
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="finance-stats">
      <Stat
        label={t('inflowLabel', { month: monthLabel(finance.inflowMonth, locale) })}
        value={formatPln(finance.inflowCents, locale)}
        sub={t('inflowSub', {
          count: finance.inflowCount,
          previousMonth: monthLabel(previousMonth(finance.inflowMonth), locale),
          previous: formatPln(finance.previousInflowCents, locale),
        })}
      />
      <Stat
        label={t('openLabel')}
        value={formatPln(finance.openCents, locale)}
        sub={t('openSub', { count: finance.openCount })}
      />
      <Stat
        label={t('overdueLabel')}
        value={formatPln(finance.overdueCents, locale)}
        sub={t('overdueSub', { count: finance.overdueCount, days: finance.oldestOverdueDays })}
      />
      <Stat
        label={t('endingLabel')}
        value={t('endingValue', { count: finance.ending.length })}
        sub={t('endingSub', { low: finance.ending.length - negative, negative })}
      />
    </div>
  );
};
