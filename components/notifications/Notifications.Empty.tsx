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
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      <h2 className="m-0 text-sm font-semibold text-[var(--ink)]">{t('filterEmpty')}</h2>
      <button
        type="button"
        onClick={onShowAll}
        className="ui-tap border-0 bg-transparent p-0 text-[13px] text-gold-ink underline-offset-4 hover:underline"
      >
        {t('filterShowAll')}
      </button>
    </div>
  );
};
