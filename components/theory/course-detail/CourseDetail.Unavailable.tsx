import EmptyState from '@/components/shared/EmptyState';
import { useTranslations } from 'next-intl';

/**
 * A course page with nothing to show: `missing` when there is no such course,
 * `notGiven` when a teacher has not given it to this student.
 */
export function CourseUnavailable({ reason }: { reason: 'missing' | 'notGiven' }) {
  const t = useTranslations('Theory');
  return (
    <div className="mx-auto w-full max-w-md px-4 py-16">
      <EmptyState
        title={t(reason === 'missing' ? 'courseMissingTitle' : 'courseNotGivenTitle')}
        description={reason === 'notGiven' ? t('courseNotGivenDescription') : undefined}
        action={{ label: t('courseUnavailableBack'), href: '/dashboard/theory' }}
      />
    </div>
  );
}
