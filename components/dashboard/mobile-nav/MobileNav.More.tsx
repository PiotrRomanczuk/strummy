'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { SidebarFooter } from '../sidebar/Sidebar.Footer';
import { isActive } from '../sidebar/Sidebar.NavItem';
import type { SidebarGroup } from '../sidebar/sidebar.helpers';

interface MobileNavMoreProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  groups: SidebarGroup[];
  allPaths: readonly string[];
  email: string;
  fullName?: string | null;
  roleLabel: string;
}

/** Design v2 1m: the rest of the role's menu, settings, theme, language, sign-out. */
export function MobileNavMore({
  isOpen,
  onOpenChange,
  groups,
  allPaths,
  email,
  fullName,
  roleLabel,
}: MobileNavMoreProps) {
  const t = useTranslations('Sidebar');
  const pathname = usePathname();

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        data-testid="mobile-nav-more-sheet"
        className="theme-strummy flex max-h-[85vh] flex-col gap-0 rounded-t-2xl border-[var(--rule)] bg-[var(--paper)] p-0 text-[var(--ink)]"
      >
        <SheetHeader className="p-4 pb-2">
          <SheetTitle className="text-[var(--ink)]">{t('moreTitle')}</SheetTitle>
        </SheetHeader>
        <nav aria-label={t('moreTitle')} className="flex-1 overflow-y-auto px-3 pb-2">
          {groups.map((group) => (
            <MobileNavMoreGroup
              key={group.id}
              group={group}
              allPaths={allPaths}
              pathname={pathname}
              onNavigate={() => onOpenChange(false)}
            />
          ))}
        </nav>
        <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SidebarFooter email={email} fullName={fullName} roleLabel={roleLabel} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function MobileNavMoreGroup({
  group,
  allPaths,
  pathname,
  onNavigate,
}: {
  group: SidebarGroup;
  allPaths: readonly string[];
  pathname: string | null;
  onNavigate: () => void;
}) {
  const tNav = useTranslations('Nav');
  return (
    <div className="mt-1">
      <p className="px-2.5 pt-2 pb-1 text-[11px] font-medium tracking-[0.14em] text-[var(--ink-4)] uppercase">
        {tNav(`groups.${group.id}`)}
      </p>
      {group.items.map((item) => {
        const active = isActive(pathname, item.path, false, allPaths);
        return (
          <Link
            key={item.id}
            prefetch={false}
            href={item.path}
            onClick={onNavigate}
            data-nav-item={item.label}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-11 items-center gap-3 rounded-lg px-2.5 text-[14px]',
              active ? 'bg-[var(--rule-2)] font-medium text-[var(--ink)]' : 'text-[var(--ink-3)]'
            )}
          >
            <item.icon className="size-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <span className="truncate">{tNav(item.id)}</span>
          </Link>
        );
      })}
    </div>
  );
}
