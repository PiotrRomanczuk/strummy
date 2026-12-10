import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';

type Props = { unread: number; onMarkAll: () => void };

/** Title, unread subtitle and "Oznacz wszystkie" (only while something is unread). */
export const NotificationsHeader = ({ unread, onMarkAll }: Props) => {
  const t = useTranslations('Notifications');
  const subtitle =
    unread === 0
      ? t('listAllCaughtUp')
      : `${unread} ${t(unread === 1 ? 'listUnreadSingular' : 'listUnreadPlural')}`;
  return (
    <ListPageHeader
      title={t('activityTitle')}
      subtitle={subtitle}
      extraActions={
        unread > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onMarkAll}
            aria-label={t('listMarkAllRead')}
          >
            <Check aria-hidden="true" />
            <span className="max-md:hidden">{t('listMarkAllRead')}</span>
            <span className="md:hidden">{t('listMarkAllShort')}</span>
          </Button>
        )
      }
    />
  );
};
