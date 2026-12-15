import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { tabHref, type FinanceTab } from './teacher-finance.helpers';

type Props = { active: FinanceTab; dueCount: number };

const BASE =
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-1 pb-2.5 text-sm no-underline';

/** Only the tabs that exist: "Do wyjaśnienia" arrives in a later change. */
export const TeacherFinanceTabs = ({ active, dueCount }: Props) => {
  const t = useTranslations('TeacherFinance');
  const items: { tab: FinanceTab; label: string; count?: number }[] = [
    { tab: 'summary', label: t('tabSummary') },
    { tab: 'due', label: t('tabDue'), count: dueCount },
    { tab: 'students', label: t('tabStudents') },
    { tab: 'income', label: t('tabIncome') },
  ];

  return (
    <nav
      className="mb-6 flex gap-6 overflow-x-auto border-b border-[var(--rule)]"
      aria-label={t('tabsLabel')}
    >
      {items.map(({ tab, label, count }) => (
        <Link
          key={tab}
          href={tabHref(tab)}
          aria-current={tab === active ? 'page' : undefined}
          className={`${BASE} ${
            tab === active
              ? 'border-[var(--gold-2)] font-medium text-[var(--ink)]'
              : 'border-transparent text-[var(--ink-3)]'
          }`}
        >
          {label}
          {count ? (
            <span className="rounded-full bg-[var(--gold-tint)] px-1.5 text-xs tabular-nums text-[var(--gold-2)]">
              {count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
};
