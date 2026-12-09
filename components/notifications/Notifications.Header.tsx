import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

type Props = { unread: number; onMarkAll: () => void };

/** Title, unread subtitle and the text button "Oznacz wszystkie" (only while something is unread). */
export const NotificationsHeader = ({ unread, onMarkAll }: Props) => {
  const t = useTranslations('Notifications');
  return (
    <div className="flex items-start justify-between gap-3.5 pt-2">
      <div>
        <h1 className="m-0 font-[family-name:var(--serif)] text-[22px] font-normal tracking-[-0.02em] text-[var(--ink)] md:text-[28px]">
          {t('activityTitle')}
        </h1>
        <p className="m-0 mt-0.5 text-[13px] text-[var(--ink-3)]">
          {unread === 0
            ? t('listAllCaughtUp')
            : `${unread} ${t(unread === 1 ? 'listUnreadSingular' : 'listUnreadPlural')}`}
        </p>
      </div>
      {unread > 0 && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onMarkAll}
          aria-label={t('listMarkAllRead')}
          className="shrink-0"
        >
          <Check aria-hidden="true" />
          <span className="max-md:hidden">{t('listMarkAllRead')}</span>
          <span className="md:hidden">{t('listMarkAllShort')}</span>
        </Button>
      )}
    </div>
  );
};
