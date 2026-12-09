'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import type { InAppNotification } from '@/lib/services/in-app-notification-service';
import { localizeNotification } from './notification-text.helpers';
import { formatRelative } from './notifications.helpers';
import { NotificationKindIcon } from './Notifications.KindIcon';

type RowProps = {
  notification: InAppNotification;
  now: Date;
  onMarkRead: (id: string) => void;
};

const TITLE = 'text-sm font-semibold leading-snug text-[var(--ink)]';

/**
 * Activity row (design v2 1a/1e): kind tile, title over a muted context line,
 * time on the right. Unread rows carry a gold bar and a warm tint. A row with
 * an `action_url` is one big link (stretched over the row) that also marks it
 * read; on a phone there is no separate button, a touch marks the row.
 */
export const NotificationRowItem = ({ notification: n, now, onMarkRead }: RowProps) => {
  const t = useTranslations('Notifications');
  const locale = useLocale();
  const text = localizeNotification(n, t);

  return (
    <li
      className={`relative grid grid-cols-[36px_minmax(0,1fr)_auto] items-start gap-3 border-t border-[var(--rule)] px-4 py-[13px] first:border-t-0 md:px-[18px] ${
        n.is_read ? '' : 'bg-[var(--gold-tint)] shadow-[inset_3px_0_0_var(--gold)]'
      }`}
    >
      <NotificationKindIcon type={n.notification_type} variant={n.variant} />
      <div className="min-w-0">
        {n.action_url ? (
          <Link
            href={n.action_url}
            onClick={() => {
              if (!n.is_read) onMarkRead(n.id);
            }}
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
          <button
            type="button"
            onClick={() => onMarkRead(n.id)}
            className="relative z-10 mt-1 border-0 bg-transparent p-0 text-xs text-gold-ink underline-offset-4 hover:underline max-md:hidden"
          >
            {t('listMarkRead')}
          </button>
        )}
      </div>
      <span className="whitespace-nowrap pt-0.5 font-[family-name:var(--mono)] text-[11px] font-medium text-[var(--ink-4)]">
        {formatRelative(n.created_at, now, t, locale)}
      </span>
      {!n.is_read && !n.action_url && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => onMarkRead(n.id)}
          className="absolute inset-0 border-0 bg-transparent md:hidden"
        />
      )}
    </li>
  );
};
