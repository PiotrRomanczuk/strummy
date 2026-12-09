import { useTranslations } from 'next-intl';

import type { InAppNotification } from '@/lib/services/in-app-notification-service';
import type { DayGroup } from './notifications.groups.helpers';
import { NotificationRowItem } from './Notifications.List.Row';

const GROUP_LABEL = { today: 'groupToday', week: 'groupWeek', older: 'groupOlder' } as const;

type Props = {
  group: DayGroup<InAppNotification>;
  now: Date;
  onMarkRead: (id: string) => void;
};

/** One day separator ("Dzisiaj", "Wcześniej w tym tygodniu", "Starsze") and its rows. */
export const NotificationsGroup = ({ group, now, onMarkRead }: Props) => {
  const t = useTranslations('Notifications');
  return (
    <section>
      <h2 className="m-0 border-y border-[var(--rule)] bg-[var(--paper)] px-4 py-2 font-[family-name:var(--mono)] text-[10.5px] font-medium uppercase tracking-[.12em] text-[var(--ink-4)] first:border-t-0 md:px-[18px]">
        {t(GROUP_LABEL[group.key])}
      </h2>
      <ul className="m-0 list-none p-0">
        {group.items.map((n) => (
          <NotificationRowItem key={n.id} notification={n} now={now} onMarkRead={onMarkRead} />
        ))}
      </ul>
    </section>
  );
};
