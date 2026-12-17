'use client';

import { useTranslations } from 'next-intl';

import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { NotificationPreference } from '@/types/notifications';
import { getNotificationTypeInfo } from './notification-preferences.helpers';
import {
  notificationTypeLabel,
  notificationTypeDescription,
} from './notification-preferences.i18n';

interface NotificationPreferencesItemProps {
  preference: NotificationPreference;
  onToggle: (enabled: boolean) => void;
  disabled?: boolean;
}

/**
 * One notification type: label, short description and its switch. Every type
 * goes out by e-mail, which the summary card says once instead of a badge here.
 */
export function NotificationPreferencesItem({
  preference,
  onToggle,
  disabled = false,
}: NotificationPreferencesItemProps) {
  const t = useTranslations('Settings');
  const info = getNotificationTypeInfo(preference.notification_type);

  if (!info) return null;

  const label = notificationTypeLabel(preference.notification_type, t);
  const id = `pref-${preference.notification_type}`;

  return (
    <li className="flex items-center justify-between gap-4 border-t border-[var(--rule-2)] px-[18px] py-3.5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="cursor-pointer text-[13.5px] font-medium text-[var(--ink)]">
          {label}
        </Label>
        <p className="m-0 mt-0.5 text-xs text-[var(--ink-4)]">
          {notificationTypeDescription(preference.notification_type, t)}
        </p>
      </div>
      <Switch
        id={id}
        checked={preference.enabled}
        onCheckedChange={onToggle}
        disabled={disabled}
        aria-label={t('notifPrefsToggleAriaLabel', { label })}
      />
    </li>
  );
}
