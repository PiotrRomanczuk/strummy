import { getTranslations } from 'next-intl/server';

import { ListPageHeader } from '@/components/shared/ListPageHeader';

/** Title, subtitle and (staff) "+ New lesson", through the shared list header. */
export const CalendarPageHeader = async ({ canCreate }: { canCreate: boolean }) => {
  const t = await getTranslations('Calendar');
  return (
    <ListPageHeader
      title={t('pageTitle')}
      subtitle={t('pageSubtitle')}
      action={canCreate ? { label: t('newLesson'), href: '/dashboard/lessons/new' } : undefined}
    />
  );
};
