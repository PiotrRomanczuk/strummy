import Link from 'next/link';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import type { TeacherFinance } from '@/lib/services/billing/teacher-finance.helpers';

import { TeacherFinanceStudentRows } from './TeacherFinance.StudentRows';
import { tabHref, type StudentFilter } from './teacher-finance.helpers';

type Props = { finance: TeacherFinance; filter: StudentFilter };

function StudentFilters({
  filter,
  counts,
}: {
  filter: StudentFilter;
  counts: Record<StudentFilter, number>;
}) {
  const t = useTranslations('TeacherFinance');
  const filters: { value: StudentFilter; label: string }[] = [
    { value: 'all', label: t('sFilterAll', { count: counts.all }) },
    { value: 'negative', label: t('sFilterNegative', { count: counts.negative }) },
    { value: 'low', label: t('sFilterLow', { count: counts.low }) },
  ];

  return (
    <nav className="flex flex-wrap gap-2" aria-label={t('studentsFilterLabel')}>
      {filters.map(({ value, label }) => (
        <Button
          key={value}
          asChild
          size="sm"
          variant={value === filter ? 'default' : 'outline'}
          className="rounded-full"
        >
          <Link
            href={tabHref('students', value)}
            aria-current={value === filter ? 'page' : undefined}
          >
            {label}
          </Link>
        </Button>
      ))}
    </nav>
  );
}

/** "Uczniowie": the lesson balance and last payment of every student, neediest first. */
export const TeacherFinanceStudents = ({ finance, filter }: Props) => {
  const t = useTranslations('TeacherFinance');
  const { students } = finance;
  const negative = students.filter((row) => row.state === 'negative');
  const low = students.filter((row) => row.state === 'low');
  const rows = { all: students, negative, low }[filter];

  if (students.length === 0) {
    return (
      <EmptyState
        variant="card"
        title={t('studentsEmptyTitle')}
        description={t('studentsEmptyText')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="finance-students">
      <StudentFilters
        filter={filter}
        counts={{ all: students.length, negative: negative.length, low: low.length }}
      />

      {rows.length === 0 ? (
        <EmptyState
          variant="card"
          title={filter === 'negative' ? t('studentsEmptyNegative') : t('studentsEmptyLow')}
        />
      ) : (
        <TeacherFinanceStudentRows rows={rows} />
      )}
    </div>
  );
};
