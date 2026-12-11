import Link from 'next/link';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';
import type { TeacherFinance as TeacherFinanceData } from '@/lib/services/billing/teacher-finance.helpers';

import { TeacherFinanceDue } from './TeacherFinance.Due';
import { TeacherFinanceLists } from './TeacherFinance.Lists';
import { TeacherFinanceStats } from './TeacherFinance.Stats';
import { TeacherFinanceTabs } from './TeacherFinance.Tabs';
import { tabHref, type DueFilter, type FinanceTab } from './teacher-finance.helpers';
import { CARD } from './teacher-finance.styles';

type Props = { finance: TeacherFinanceData; tab: FinanceTab; filter: DueFilter };

/** The Finanse page of a teacher or admin: money of all their students in one place. */
export const TeacherFinance = ({ finance, tab, filter }: Props) => {
  const t = useTranslations('TeacherFinance');

  return (
    <div
      className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-7 text-[var(--ink)] sm:px-8"
      data-testid="teacher-finance"
    >
      <p className="font-[var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
        {t('eyebrow')}
      </p>
      <div className="mb-6">
        <ListPageHeader title={t('title')} subtitle={t('subtitle')} />
      </div>

      {finance.hasLoadError ? (
        <section
          className={`${CARD} flex flex-col items-center gap-2 px-6 py-11 text-center`}
          role="alert"
        >
          <h2 className="m-0 font-[var(--serif)] text-xl font-normal">{t('errorTitle')}</h2>
          <p className="m-0 text-[13.5px] text-[var(--ink-3)]">{t('errorText')}</p>
          <Button asChild variant="outline" size="sm" className="mt-2">
            <Link href={tabHref(tab, filter)}>{t('errorRetry')}</Link>
          </Button>
        </section>
      ) : !finance.hasSales ? (
        <EmptyState
          variant="card"
          title={t('emptyTitle')}
          description={t('emptyText')}
          action={{ label: t('emptyAction'), href: '/dashboard/settings?tab=billing' }}
        />
      ) : (
        <>
          <TeacherFinanceTabs active={tab} dueCount={finance.openCount} />
          {tab === 'due' ? (
            <TeacherFinanceDue finance={finance} filter={filter} />
          ) : (
            <>
              <TeacherFinanceStats finance={finance} />
              <TeacherFinanceLists finance={finance} />
            </>
          )}
        </>
      )}
    </div>
  );
};
