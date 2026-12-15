import { Bell } from 'lucide-react';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';

/** Nothing at all yet: no summary, no chips (design v2 1c). */
export const NotificationsEmpty = () => {
  const t = useTranslations('Notifications');
  return (
    <EmptyState icon={Bell} title={t('listEmptyTitle')} description={t('listEmptyDescription')} />
  );
};

/** A category with no rows: one line and a way back to everything. */
/**
 * The filter runs over the pages loaded so far. While older pages exist the
 * category may still have entries there, so say so instead of "nothing"
 * next to a "Load more" button (#3757).
 */
export const NotificationsFilterEmpty = ({
  onShowAll,
  hasMore = false,
}: {
  onShowAll: () => void;
  hasMore?: boolean;
}) => {
  const t = useTranslations('Notifications');
  return (
    <EmptyState
      variant="filtered"
      title={t(hasMore ? 'filterEmptyLoaded' : 'filterEmpty')}
      description={hasMore ? t('filterEmptyLoadedHint') : undefined}
      onClearFilters={onShowAll}
    />
  );
};
