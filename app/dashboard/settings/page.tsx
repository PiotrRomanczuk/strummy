import '@/app/design-tokens.css';

import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { redirect } from 'next/navigation';

import { Settings } from '@/components/settings/Settings';
import { IntegrationsSection } from '@/components/settings/IntegrationsSection';
import { isGoogleConnectOffered } from '@/lib/config/google-connect';
import { SettingsShell, type SettingsTab } from '@/components/settings/Settings.Shell';
import { rolesOf } from '@/components/settings/settings.helpers';
import { getTranslations } from 'next-intl/server';
import { ApiKeyManager } from '@/components/settings/ApiKeyManager';
import { BillingSettings } from '@/components/settings/billing/BillingSettings';
import { getBillingSettings, getLessonPackages } from '@/lib/services/billing/billing-queries';
import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { DELETION_GRACE_PERIOD_DAYS } from '@/lib/auth/account-deletion.constants';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  weight: ['400', '500'],
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  axes: ['opsz'],
  display: 'swap',
});

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const { user, profileId, isAdmin, isTeacher, isStudent, isParent } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/settings');
  }

  const supabase = await createClient();
  // user.id is the auth id, never profiles.id -- that PK is independently
  // minted by handle_new_user (only equal to the auth id by historical
  // coincidence for accounts predating the identity-model rebuild).
  const { data } = await supabase
    .from('profiles')
    .select('full_name, phone, avatar_url, deletion_requested_at')
    .eq('user_id', user.id)
    .single();

  const deletionRequestedAt = data?.deletion_requested_at as string | null | undefined;
  const deletionScheduledFor = deletionRequestedAt
    ? new Date(
        new Date(deletionRequestedAt).getTime() + DELETION_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000
      ).toISOString()
    : null;

  const { data: googleIntegration } = await supabase
    .from('user_integrations')
    .select('user_id')
    .eq('user_id', user.id)
    .eq('provider', 'google')
    .maybeSingle();

  // Integrations and API keys are studio-operator tools. A student has no
  // documented use for a long-lived programmatic credential, and showing the
  // section invites them to mint one.
  const showIntegrations = isAdmin || isTeacher;

  const active: SettingsTab =
    showIntegrations && (tab === 'integrations' || tab === 'apiKeys' || tab === 'billing')
      ? tab
      : 'profile';
  const billing =
    active === 'billing'
      ? await Promise.all([getLessonPackages(profileId), getBillingSettings(profileId)])
      : null;
  const t = await getTranslations('Settings');
  const sub =
    active === 'integrations'
      ? t('integrationsSub')
      : active === 'apiKeys'
        ? t('apiKeysDescription')
        : active === 'billing'
          ? t('billingSub')
          : t('pageSubtitle');

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <SettingsShell active={active} showOperatorTabs={showIntegrations} sub={sub}>
        {active === 'profile' && (
          <Settings
            userId={user.id}
            email={user.email ?? ''}
            fullName={(data?.full_name as string) ?? null}
            phone={(data?.phone as string) ?? null}
            avatarUrl={(data?.avatar_url as string) ?? null}
            roles={rolesOf({
              teacher: isTeacher,
              admin: isAdmin,
              student: isStudent,
              parent: isParent,
            })}
            deletionScheduledFor={deletionScheduledFor}
          />
        )}
        {active === 'integrations' && (
          <IntegrationsSection
            isGoogleConnected={Boolean(googleIntegration)}
            canConnectGoogle={isGoogleConnectOffered()}
          />
        )}
        {active === 'apiKeys' && <ApiKeyManager />}
        {billing && <BillingSettings packages={billing[0]} settings={billing[1]} />}
      </SettingsShell>
    </div>
  );
}
