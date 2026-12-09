import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { UserListFilters } from '@/lib/services/users-list-queries';
import { activeTabFor, filtersForTab, usersListHref, type StatusTab } from './users-list.helpers';

type Props = {
  filters: UserListFilters;
  /** "Nieaktywni" is admin-only: RLS hides deactivated people from teachers. */
  isAdmin: boolean;
  /** Rows on screen; shown on the open tab only (the other tabs' totals need a backend count). */
  count: number;
};

/** Design v2 status tabs. Each is a link to the URL parameters the list already understood. */
export const UsersListTabs = ({ filters, isAdmin, count }: Props) => {
  const t = useTranslations('Users');
  const current = activeTabFor(filters);
  const tabs: StatusTab[] = isAdmin
    ? ['active', 'unclaimed', 'inactive', 'archived']
    : ['active', 'unclaimed', 'archived'];

  return (
    <nav
      aria-label={t('tabsAriaLabel')}
      className="-mx-1 flex min-w-0 max-w-full gap-1.5 overflow-x-auto px-1 py-0.5"
    >
      {tabs.map((tab) => {
        const isOn = tab === current;
        return (
          <Link
            key={tab}
            href={usersListHref(filtersForTab(filters, tab))}
            aria-current={isOn ? 'page' : undefined}
            data-testid={`users-tab-${tab}`}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[13px] no-underline transition-colors max-md:min-h-11',
              isOn
                ? 'border-[var(--ink)] bg-[var(--ink)] font-medium text-[var(--paper)]'
                : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:border-[var(--ink-4)]'
            )}
          >
            {t(`tab.${tab}`)}
            {isOn && (
              <span className="font-[family-name:var(--mono)] text-[11px] opacity-70">{count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
};
