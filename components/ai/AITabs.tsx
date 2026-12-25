'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/** The three AI assistant screens, in tab order. `key` is the `AI.tabs.*` message key. */
export const AI_TABS = [
  { key: 'tools', href: '/dashboard/ai' },
  { key: 'chat', href: '/dashboard/ai/chat' },
  { key: 'history', href: '/dashboard/ai/history' },
] as const;

export type AITabKey = (typeof AI_TABS)[number]['key'];

/** The tab a pathname belongs to; `null` outside the AI screens. */
export function getActiveAITab(pathname: string | null): AITabKey | null {
  if (!pathname) return null;
  const path = pathname.replace(/\/+$/, '');
  // Longest href wins: "/dashboard/ai/chat" also starts with the tools href.
  const matches = AI_TABS.filter((tab) => path === tab.href || path.startsWith(`${tab.href}/`));
  const best = matches.sort((a, b) => b.href.length - a.href.length)[0];
  return best?.key ?? null;
}

interface AITabsProps {
  /** Overrides the tab taken from the address (rarely needed). */
  active?: AITabKey;
  className?: string;
}

/**
 * "Narzędzia · Czat · Historia" tabs shared by the three AI screens.
 * The active tab comes from the current address; each tab is a plain link.
 */
export function AITabs({ active, className }: AITabsProps) {
  const t = useTranslations('AI');
  const pathname = usePathname();
  const current = active ?? getActiveAITab(pathname);

  return (
    <nav aria-label={t('tabsAriaLabel')} className={cn('ui-tabs', className)}>
      {AI_TABS.map((tab) => {
        const isActive = tab.key === current;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={isActive ? 'page' : undefined}
            className={cn('ui-tab', isActive && 'is-active')}
          >
            {t(`tabs.${tab.key}`)}
          </Link>
        );
      })}
    </nav>
  );
}
