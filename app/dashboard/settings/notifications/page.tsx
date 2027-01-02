import '@/app/design-tokens.css';

import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';

import { NotificationPreferences } from '@/components/settings/notification-preferences';
import { SettingsShell } from '@/components/settings/Settings.Shell';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { canManageBilling } from '@/lib/access/billing-access';

export async function generateMetadata() {
  const t = await getTranslations('Settings');
  return { title: t('notificationsLinkTitle') };
}

export default async function Page() {
  const { user, profileId, isAdmin, isTeacher, isStudent } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/settings/notifications');
  }
  const t = await getTranslations('Settings');

  return (
    <div className="theme-strummy">
      <SettingsShell
        active="notifications"
        showOperatorTabs={isAdmin || isTeacher}
        showBillingTab={canManageBilling({ isAdmin })}
        sub={t('notificationsSub')}
      >
        <NotificationPreferences
          profileId={profileId}
          roles={[
            ...(isAdmin ? (['admin'] as const) : []),
            ...(isTeacher ? (['teacher'] as const) : []),
            ...(isStudent ? (['student'] as const) : []),
          ]}
        />
      </SettingsShell>
    </div>
  );
}
