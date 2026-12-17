'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import {
  getInAppNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '@/app/actions/in-app-notifications';
import { DataList } from '@/components/shared/DataList';
import type { InAppNotification } from '@/lib/services/in-app-notification-service';
import { NotificationsDigest } from './feed/Notifications.Digest';
import { NotificationsEmpty, NotificationsFilterEmpty } from './feed/Notifications.Empty';
import {
  NotificationsFilters,
  toNotificationFilter,
  type NotificationFilter,
} from './feed/Notifications.Filters';
import { NotificationsGroup } from './feed/Notifications.Group';
import { NOTIFICATIONS_TEMPLATE } from './Notifications.List.Row';
import { NotificationsHeader } from './feed/Notifications.Header';
import { kindMeta } from './Notifications.KindIcon';
import { NotificationsMore } from './feed/Notifications.More';
import { countDigest, groupByDay } from './feed/notification-groups.helpers';

type Props = {
  initialNotifications: InAppNotification[];
  userId: string;
  now: Date;
  pageSize: number;
  /**
   * Every unread row the account has, not just the loaded ones: the number the
   * topbar bell shows. Falls back to counting the loaded rows.
   */
  unreadTotal?: number;
};

/**
 * The whole activity screen: header, summary, chips, day groups and "Załaduj
 * więcej". Marking read is optimistic and rolls back when the action fails.
 * Re-syncs from `initialNotifications` when the server component re-renders.
 */
export const NotificationsList = ({
  initialNotifications,
  userId,
  now,
  pageSize,
  unreadTotal,
}: Props) => {
  const [notifications, setNotifications] = useState(initialNotifications);
  const [offset, setOffset] = useState(initialNotifications.length);
  const [hasMore, setHasMore] = useState(initialNotifications.length === pageSize);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [readLocally, setReadLocally] = useState(0);
  const { filter, hrefFor, showAll } = useFilterParam();
  const t = useTranslations('Notifications');

  useEffect(() => {
    setNotifications(initialNotifications);
    setOffset(initialNotifications.length);
    setHasMore(initialNotifications.length === pageSize);
    setReadLocally(0);
  }, [initialNotifications, unreadTotal, pageSize]);

  const unread =
    unreadTotal === undefined
      ? notifications.filter((n) => !n.is_read).length
      : Math.max(0, unreadTotal - readLocally);

  const setRead = (ids: Set<string> | 'all', isRead: boolean) =>
    setNotifications((prev) =>
      prev.map((n) => (ids === 'all' || ids.has(n.id) ? { ...n, is_read: isRead } : n))
    );

  const handleLoadMore = async () => {
    setIsLoadingMore(true);
    setHasLoadError(false);
    try {
      const nextPage = await getInAppNotifications(userId, { limit: pageSize, offset });
      setNotifications((prev) => [...prev, ...nextPage]);
      setOffset((prev) => prev + nextPage.length);
      setHasMore(nextPage.length === pageSize);
    } catch {
      setHasLoadError(true);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.is_read) return;
    setRead(new Set([id]), true);
    setReadLocally((count) => count + 1);
    const isDone = await markNotificationAsRead(id).catch(() => false);
    if (isDone) return;
    setRead(new Set([id]), false);
    setReadLocally((count) => Math.max(0, count - 1));
  };

  const handleMarkAll = async () => {
    const previous = notifications;
    const previousLocal = readLocally;
    setRead('all', true);
    setReadLocally(unreadTotal ?? 0);
    const isDone = await markAllNotificationsAsRead(userId).catch(() => false);
    if (isDone) return;
    setNotifications(previous);
    setReadLocally(previousLocal);
  };

  const shown = useMemo(
    () =>
      filter === 'all'
        ? notifications
        : notifications.filter((n) => kindMeta(n.notification_type, n.variant).category === filter),
    [notifications, filter]
  );
  const groups = useMemo(() => groupByDay(shown, now), [shown, now]);
  const counts = hasMore ? null : countDigest(notifications, now);

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-4">
      <NotificationsHeader unread={unread} onMarkAll={handleMarkAll} />
      {notifications.length > 0 && (
        <>
          <NotificationsDigest unread={unread} counts={counts} />
          <NotificationsFilters value={filter} hrefFor={hrefFor} />
        </>
      )}
      <DataList
        columns={[{ label: t('listColActivity') }, { label: t('listColWhen'), align: 'right' }]}
        template={NOTIFICATIONS_TEMPLATE}
        empty={
          notifications.length === 0 ? (
            <NotificationsEmpty />
          ) : (
            <NotificationsFilterEmpty onShowAll={showAll} hasMore={hasMore} />
          )
        }
      >
        {groups.map((group) => (
          <NotificationsGroup key={group.key} group={group} now={now} onMarkRead={handleMarkRead} />
        ))}
      </DataList>
      {hasMore && (
        <NotificationsMore
          isLoading={isLoadingMore}
          hasError={hasLoadError}
          onLoad={handleLoadMore}
        />
      )}
    </div>
  );
};

/** The category chip lives in the address (`?filter=lessons`), as on every list. */
function useFilterParam() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const filter = toNotificationFilter(params.get('filter'));
  const hrefFor = (next: NotificationFilter) => {
    const query = new URLSearchParams(params.toString());
    if (next === 'all') query.delete('filter');
    else query.set('filter', next);
    const qs = query.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  return { filter, hrefFor, showAll: () => router.push(hrefFor('all'), { scroll: false }) };
}
