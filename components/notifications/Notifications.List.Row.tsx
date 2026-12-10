'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { DataListCell, DataListRow } from '@/components/shared/DataList';
import { Button } from '@/components/ui/button';
import type { InAppNotification } from '@/lib/services/in-app-notification-service';
import { localizeNotification } from './notification-text.helpers';
import { formatRelative } from './notifications.helpers';
import { NotificationKindIcon } from './Notifications.KindIcon';

type RowProps = {
  notification: InAppNotification;
  now: Date;
  onMarkRead: (id: string) => void;
};

/** Grid of the activity list: what happened, when. */
export const NOTIFICATIONS_TEMPLATE = 'minmax(0,1fr) auto';

const TITLE = 'text-sm font-semibold leading-snug text-[var(--ink)]';

/**
 * Activity row (design v2 1a/1e) as a DataList row: kind tile, title over a
 * muted context line, time on the right. Unread rows are the list's
 * highlighted rows (gold bar, warm tint). A row with an `action_url` is one big
 * link (stretched over the row) that also marks it read; on a phone a touch
 * anywhere marks an unread row without a link.
 */
export const NotificationRowItem = ({ notification: n, now, onMarkRead }: RowProps) => {
  const t = useTranslations('Notifications');
  const locale = useLocale();
  const when = formatRelative(n.created_at, now, t, locale);
  const markRead = () => {
    if (!n.is_read) onMarkRead(n.id);
  };

  return (
    <DataListRow
      template={NOTIFICATIONS_TEMPLATE}
      selected={!n.is_read}
      mobileSplit
      mobileTrail={<span className="font-[family-name:var(--mono)] text-[11px]">{when}</span>}
    >
      <div className="flex min-w-0 items-start gap-3">
        <NotificationKindIcon type={n.notification_type} variant={n.variant} />
        <NotificationRowText notification={n} onMarkRead={markRead} />
      </div>
      <DataListCell align="right" mono>
        {when}
      </DataListCell>
      {!n.is_read && !n.action_url && (
        <Button
          type="button"
          variant="link"
          tabIndex={-1}
          aria-hidden="true"
          onClick={markRead}
          className="absolute inset-0 h-full md:hidden"
        />
      )}
    </DataListRow>
  );
};

type TextProps = { notification: InAppNotification; onMarkRead: () => void };

/** Title (a stretched link when there is somewhere to go), context line, "Oznacz jako przeczytane". */
const NotificationRowText = ({ notification: n, onMarkRead: markRead }: TextProps) => {
  const t = useTranslations('Notifications');
  const text = localizeNotification(n, t);
  return (
    <div className="min-w-0">
      {n.action_url ? (
        <Link
          href={n.action_url}
          onClick={markRead}
          className={`${TITLE} no-underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-[var(--gold)]`}
        >
          {text.title}
        </Link>
      ) : (
        <div className={TITLE}>{text.title}</div>
      )}
      {text.body && (
        <div className="mt-0.5 text-[13px] leading-snug text-[var(--ink-3)]">{text.body}</div>
      )}
      {!n.is_read && (
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={markRead}
          className="relative z-10 h-auto p-0 max-md:hidden"
        >
          {t('listMarkRead')}
        </Button>
      )}
    </div>
  );
};
