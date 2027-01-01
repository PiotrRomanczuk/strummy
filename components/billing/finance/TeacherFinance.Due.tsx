import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { formatPln } from '@/lib/services/billing/package-price';
import type { DueSale, TeacherFinance } from '@/lib/services/billing/teacher-finance.helpers';

import { TeacherFinanceDueRows } from './TeacherFinance.DueRows';
import { tabHref, type DueFilter } from './teacher-finance.helpers';

type Props = { finance: TeacherFinance; filter: DueFilter };

/** "Należności": every unpaid sale, overdue first, with the total still owed. */
export const TeacherFinanceDue = ({ finance, filter }: Props) => {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const rows: DueSale[] =
    filter === 'overdue' ? finance.due.filter((s) => s.isOverdue) : finance.due;
  const total = rows.reduce((sum, row) => sum + row.amountCents, 0);

  if (finance.due.length === 0) {
    return <EmptyState variant="card" title={t('dueEmptyTitle')} description={t('dueEmptyText')} />;
  }

  const filters: { value: DueFilter; label: string }[] = [
    { value: 'all', label: t('filterAll', { count: finance.openCount }) },
    { value: 'overdue', label: t('filterOverdue', { count: finance.overdueCount }) },
  ];

  return (
    <div className="flex flex-col gap-4" data-testid="finance-due">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-2" aria-label={t('filterLabel')}>
          {filters.map(({ value, label }) => (
            <Button
              key={value}
              asChild
              size="sm"
              variant={value === filter ? 'default' : 'outline'}
              className="rounded-full"
            >
              <Link
                href={tabHref('due', value)}
                aria-current={value === filter ? 'page' : undefined}
              >
                {label}
              </Link>
            </Button>
          ))}
        </nav>
        <p className="m-0 text-sm text-[var(--ink-3)]">
          {t('total')}:{' '}
          <strong className="font-medium tabular-nums text-[var(--ink)]">
            {formatPln(total, locale)}
          </strong>
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState variant="card" title={t('dueEmptyFilter')} />
      ) : (
        <TeacherFinanceDueRows rows={rows} />
      )}
    </div>
  );
};
