'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { NOTIFICATION_CATEGORY_INFO, type NotificationAudience } from '@/types/notifications';
import { SettingsCard } from '../Settings.Card';
import { NotificationPreferencesItem } from './NotificationPreferences.Item';
import { useNotificationPreferences } from './useNotificationPreferences';
import {
  areAllPreferencesEnabled,
  filterPreferencesByRole,
  groupPreferencesByCategory,
  sortPreferences,
} from './notification-preferences.helpers';
import {
  notificationCategoryDescription,
  notificationCategoryName,
} from './notification-preferences.i18n';

type Props = {
  profileId: string;
  /** Roles of the signed-in user; types meant for other roles are not listed. */
  roles?: readonly NotificationAudience[];
};

const CATEGORIES = Object.keys(NOTIFICATION_CATEGORY_INFO) as Array<
  keyof typeof NOTIFICATION_CATEGORY_INFO
>;

/** Notification preferences (design v2 4a-4c): a summary card, then a card per category. */
export default function NotificationPreferences({ profileId, roles = [] }: Props) {
  const t = useTranslations('Settings');
  const { preferences, isLoading, loadFailed, saveFailed, togglePreference, toggleAll, refresh } =
    useNotificationPreferences(profileId);

  if (isLoading) {
    return (
      <SettingsCard>
        <div role="status" aria-busy="true" className="divide-y divide-[var(--rule-2)]">
          <span className="sr-only">{t('notifPrefsLoading')}</span>
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center gap-3 px-[18px] py-3.5">
              <Skeleton className="h-3 flex-1 bg-[var(--rule-2)]" />
              <Skeleton className="h-5 w-9 rounded-full bg-[var(--rule-2)]" />
            </div>
          ))}
        </div>
      </SettingsCard>
    );
  }

  if (loadFailed) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex items-center justify-between gap-3">
          <span>{t('notifPrefsLoadError')}</span>
          <Button type="button" variant="link" size="sm" onClick={() => void refresh()}>
            {t('notifPrefsRetry')}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const visible = sortPreferences(filterPreferencesByRole(preferences, roles));
  const grouped = groupPreferencesByCategory(visible);
  const allEnabled = areAllPreferencesEnabled(visible);
  const enabledCount = visible.filter((p) => p.enabled).length;

  if (visible.length === 0) {
    return (
      <SettingsCard>
        <p className="m-0 px-6 py-10 text-center text-[13px] text-[var(--ink-3)]">
          {t('notifPrefsEmpty')}
        </p>
      </SettingsCard>
    );
  }

  return (
    <div className="max-w-[720px] space-y-4">
      {saveFailed && (
        <Alert variant="destructive">
          <AlertDescription>{t('notifPrefsSaveError')}</AlertDescription>
        </Alert>
      )}

      <SettingsCard>
        <div className="flex items-center gap-3 px-[18px] py-3.5">
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-medium text-[var(--ink)]">
              {t('notifPrefsHeaderTitle')}
            </div>
            <p className="m-0 mt-0.5 text-xs text-[var(--ink-4)]">
              {t('notifPrefsSummary', { enabled: enabledCount, total: visible.length })}
            </p>
          </div>
          <Label htmlFor="toggle-all" className="cursor-pointer text-[13px] text-[var(--ink-3)]">
            {allEnabled ? t('notifPrefsDisableAll') : t('notifPrefsEnableAll')}
          </Label>
          <Switch
            id="toggle-all"
            checked={allEnabled}
            onCheckedChange={toggleAll}
            aria-label={t('notifPrefsToggleAllAriaLabel')}
          />
        </div>
      </SettingsCard>

      {CATEGORIES.map((category) => {
        const items = grouped[category] ?? [];
        if (items.length === 0) return null;

        return (
          <SettingsCard
            key={category}
            title={notificationCategoryName(category, t)}
            className="[&_h2]:text-base"
          >
            <p className="m-0 border-b border-[var(--rule-2)] px-[18px] pb-3 text-xs text-[var(--ink-4)]">
              {notificationCategoryDescription(category, t)}
            </p>
            <ul className="m-0 list-none p-0">
              {items.map((pref) => (
                <NotificationPreferencesItem
                  key={pref.id}
                  preference={pref}
                  onToggle={(enabled) => togglePreference(pref.notification_type, enabled)}
                />
              ))}
            </ul>
          </SettingsCard>
        );
      })}

      {allEnabled && (
        <button
          type="button"
          onClick={() => toggleAll(false)}
          className="text-[13px] text-[var(--ink-3)] underline underline-offset-2 hover:text-[var(--ink)]"
        >
          {t('notifPrefsUnsubscribeAll')}
        </button>
      )}
    </div>
  );
}
