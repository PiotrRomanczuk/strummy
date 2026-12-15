import type { InAppNotification } from '@/lib/services/in-app-notification-service';
import { NotificationsList } from './Notifications.List';

export const NOTIFICATIONS_PAGE_SIZE = 30;

type Props = {
  notifications: InAppNotification[];
  userId: string;
  now: Date;
  /**
   * Every unread row the user has — the number the topbar bell shows. The page
   * only loads the latest NOTIFICATIONS_PAGE_SIZE rows, so counting those would
   * say "30 unread" next to a bell saying 519.
   */
  unreadTotal?: number;
};

/** Activity feed (design v2 "Aktywność"): the page frame around the interactive list. */
export const Notifications = ({ notifications, userId, now, unreadTotal }: Props) => (
  <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-snug text-[var(--ink)]">
    <NotificationsList
      initialNotifications={notifications}
      userId={userId}
      now={now}
      pageSize={NOTIFICATIONS_PAGE_SIZE}
      unreadTotal={unreadTotal}
    />
  </div>
);
