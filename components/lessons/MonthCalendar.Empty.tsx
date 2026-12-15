import { CalendarDays } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

/** A month without lessons; staff get a "new lesson" action. */
export const MonthCalendarEmpty = async ({ canCreate }: { canCreate: boolean }) => {
  const t = await getTranslations('Calendar');
  return (
    <div className="mt-4 rounded-[14px] border border-[var(--rule)] bg-[var(--card)]">
      <EmptyState
        icon={CalendarDays}
        title={t('agendaEmpty')}
        action={canCreate ? { label: t('newLesson'), href: '/dashboard/lessons/new' } : undefined}
      />
    </div>
  );
};
