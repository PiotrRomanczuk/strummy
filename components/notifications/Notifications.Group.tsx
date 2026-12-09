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

/** One day separator ("Dzisiaj", "Wcześniej w tym tygodniu", "Starsze") and its DataList rows. */
export const NotificationsGroup = ({ group, now, onMarkRead }: Props) => {
  const t = useTranslations('Notifications');
  return (
    <section aria-labelledby={`notif-group-${group.key}`}>
      <h2
        id={`notif-group-${group.key}`}
        className="m-0 border-b border-[var(--rule)] bg-[var(--paper)] px-5 py-2 font-[family-name:var(--mono)] text-[11px] font-medium tracking-[.12em] text-[var(--ink-4)] uppercase"
      >
        {t(GROUP_LABEL[group.key])}
      </h2>
      {group.items.map((n) => (
        <NotificationRowItem key={n.id} notification={n} now={now} onMarkRead={onMarkRead} />
      ))}
    </section>
  );
};
