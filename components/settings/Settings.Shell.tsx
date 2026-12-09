import type { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';

export type SettingsTab = 'profile' | 'notifications' | 'billing' | 'integrations' | 'apiKeys';

const TAB_HREF: Record<SettingsTab, string> = {
  profile: '/dashboard/settings',
  notifications: '/dashboard/settings/notifications',
  billing: '/dashboard/settings?tab=billing',
  integrations: '/dashboard/settings?tab=integrations',
  apiKeys: '/dashboard/settings?tab=apiKeys',
};
const TAB_KEY: Record<SettingsTab, string> = {
  profile: 'tabProfile',
  notifications: 'tabNotifications',
  billing: 'tabBilling',
  integrations: 'tabIntegrations',
  apiKeys: 'tabApiKeys',
};

/** Tabs every signed-in user sees; the rest are studio-operator tools (teachers/admins). */
const MEMBER_TABS: SettingsTab[] = ['profile', 'notifications'];
const OPERATOR_TABS: SettingsTab[] = ['billing', 'integrations', 'apiKeys'];

type Props = {
  active: SettingsTab;
  /** Payments, integrations and API keys are studio-operator tools (teachers/admins). */
  showOperatorTabs: boolean;
  /** Line under the page heading; each tab says what it is for. */
  sub?: string;
  /** The tab's own content: one or more `SettingsCard`s (or anything else). */
  children: ReactNode;
};

/**
 * Frame of every settings tab (design v2 "Ustawienia", 1a/1f): the tab rail on
 * the left (a scrolling strip above the content below 860 px), then the page
 * heading and whatever the tab hands in as `children`. A tab brings its own
 * content; the shell only draws the rail and the heading.
 */
export async function SettingsShell({ active, showOperatorTabs, sub, children }: Props) {
  const t = await getTranslations('Settings');
  const tabs = showOperatorTabs ? [...MEMBER_TABS, ...OPERATOR_TABS] : MEMBER_TABS;
  const title = t(TAB_KEY[active]);

  return (
    <div className="grid min-h-[calc(100dvh-56px)] grid-cols-1 content-start bg-[var(--ivory)] text-[13px] leading-snug text-[var(--ink)] min-[860px]:grid-cols-[210px_minmax(0,1fr)] min-[860px]:items-start min-[860px]:gap-8 min-[860px]:px-10 min-[860px]:py-8">
      <nav
        aria-label={t('railTitle')}
        className="border-b border-[var(--rule)] px-3 pt-3 pb-2 min-[860px]:border-b-0 min-[860px]:p-0"
      >
        <div className="hidden min-[860px]:block">
          <div className="font-[family-name:var(--mono)] text-[11px] tracking-[0.14em] text-[var(--ink-4)] uppercase">
            {t('railEyebrow')}
          </div>
          <h2 className="m-0 mt-1 mb-4 font-[family-name:var(--serif)] text-[28px] font-normal tracking-[-0.02em]">
            {t('railTitle')}
          </h2>
        </div>
        <div className="flex gap-1.5 overflow-x-auto min-[860px]:grid min-[860px]:gap-0.5 min-[860px]:overflow-visible">
          {tabs.map((tab) => {
            const isActive = tab === active;
            return (
              <Link
                key={tab}
                href={TAB_HREF[tab]}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'block shrink-0 rounded-lg px-3 py-2.5 whitespace-nowrap text-[var(--ink-2)] no-underline transition-colors hover:bg-[var(--gold-tint)]/60 max-md:min-h-11',
                  isActive &&
                    'bg-[var(--gold-tint)] text-[var(--ink)] shadow-[inset_0_-2px_0_var(--gold)] min-[860px]:shadow-[inset_2px_0_0_var(--gold)]'
                )}
              >
                <span className="block text-sm font-medium">{t(TAB_KEY[tab])}</span>
                <span className="mt-px hidden text-xs text-[var(--ink-4)] min-[860px]:block">
                  {t(`${TAB_KEY[tab]}Sub`)}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="min-w-0 px-4 pt-5 pb-12 min-[860px]:p-0">
        <div className="mb-6">
          <div className="font-[family-name:var(--mono)] text-[11px] tracking-[0.16em] text-[var(--ink-4)] uppercase">
            {t('headerEyebrow', { tab: title })}
          </div>
          <h1 className="m-0 mt-1 mb-2 font-[family-name:var(--serif)] text-[28px] font-normal tracking-[-0.02em] md:text-[38px]">
            {title}
          </h1>
          {sub && (
            <p className="m-0 max-w-[680px] text-sm leading-relaxed text-[var(--ink-3)]">{sub}</p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
