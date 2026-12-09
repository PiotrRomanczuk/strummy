import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

import { buildHref, type LessonsListFilters } from './lessons-list.helpers';

type Props = {
  canCreate: boolean;
  filters: LessonsListFilters;
};

/**
 * The three empty states of design v2 (1c): a teacher with no lessons (with a
 * way to schedule one), a student with none, and a filter that matches nothing
 * (with a way back to the unfiltered list).
 */
export const LessonsListEmpty = async ({ canCreate, filters }: Props) => {
  const t = await getTranslations('Lessons');
  const isFiltered = filters.statuses.length > 0 || filters.year !== undefined;

  if (isFiltered) {
    return (
      <EmptyState
        title={t('listEmptyFilteredTitle')}
        description={t('listEmptyFilteredHint')}
        action={{
          label: t('listShowAll'),
          href: buildHref({ statuses: [], year: undefined }, filters),
        }}
      />
    );
  }
  if (canCreate) {
    return (
      <EmptyState
        title={t('listEmptyStaffTitle')}
        description={t('listEmptyStaffHint')}
        action={{ label: t('newLesson'), href: '/dashboard/lessons/new' }}
      />
    );
  }
  return <EmptyState title={t('listEmptyStudentTitle')} description={t('listEmptyStudentHint')} />;
};
