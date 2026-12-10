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
export const NotificationsFilterEmpty = ({ onShowAll }: { onShowAll: () => void }) => {
  const t = useTranslations('Notifications');
  return <EmptyState variant="filtered" title={t('filterEmpty')} onClearFilters={onShowAll} />;
};
