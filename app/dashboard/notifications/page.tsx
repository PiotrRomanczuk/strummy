import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { Notifications, NOTIFICATIONS_PAGE_SIZE } from '@/components/notifications/Notifications';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getInAppNotifications } from '@/app/actions/in-app-notifications';
import { getUnreadCount } from '@/lib/services/in-app-notification-service';
import { themeFontClass } from '@/components/shared/fonts.constants';

export default async function NotificationsPage() {
  const { user, profileId } = await getUserWithRolesSSR();
  if (!user || !profileId) {
    redirect('/sign-in?redirect=/dashboard/notifications');
  }

  // Rows are keyed by profiles.id, not the auth id (S2) — see the actions file.
  const now = new Date();
  const [notifications, unreadTotal] = await Promise.all([
    getInAppNotifications(profileId, { limit: NOTIFICATIONS_PAGE_SIZE }),
    getUnreadCount(profileId), // same count as the topbar bell
  ]);

  return (
    <div className={themeFontClass}>
      <Notifications
        notifications={notifications}
        userId={profileId}
        now={now}
        unreadTotal={unreadTotal}
      />
    </div>
  );
}
