'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MoreHorizontal, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { isActive } from '../sidebar/Sidebar.NavItem';
import type { RoleFlags } from '../sidebar/sidebar.helpers';
import { MobileNavMore } from './MobileNav.More';
import {
  getMobileNav,
  hidesMobileNav,
  showsPrimaryAction,
  type MobileNavModel,
} from './mobile-nav.helpers';
import { useMediaQuery } from '@/hooks/useMediaQuery';

interface MobileNavProps {
  roles: RoleFlags;
  email: string;
  fullName?: string | null;
  roleLabel: string;
  canCreateLesson?: boolean;
}

const slotClass =
  'relative flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] min-[360px]:text-[11px] focus-visible:ring-2 focus-visible:ring-[var(--gold)] focus-visible:outline-none';

function GoldMark() {
  return (
    <span
      aria-hidden="true"
      className="absolute top-0 h-[3px] w-8 rounded-b-[3px] bg-[var(--gold)]"
    />
  );
}

function MobileNavItem({
  item,
  isActive: active,
}: {
  item: MobileNavModel['primary'][number];
  isActive: boolean;
}) {
  const tNav = useTranslations('Nav');
  // A slot is ~59 px at 320: "My Lessons" was cut to "My Less…" (#3755).
  const tShort = useTranslations('NavShort');
  const label = tShort.has(item.id) ? tShort(item.id) : tNav(item.id);
  return (
    <Link
      prefetch={false}
      href={item.path}
      data-nav-item={item.label}
      data-active={active ? 'true' : 'false'}
      aria-current={active ? 'page' : undefined}
      className={cn(slotClass, active ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-4)]')}
    >
      {active && <GoldMark />}
      <item.icon className="size-5" strokeWidth={1.6} aria-hidden="true" />
      <span className="max-w-full truncate px-0.5">{label}</span>
    </Link>
  );
}

/** Floating primary action ("new lesson") above the bottom bar. */
function MobileNavFab() {
  const tTop = useTranslations('Topbar');
  return (
    <Link
      prefetch={false}
      href="/dashboard/lessons/new"
      aria-label={tTop('newLesson')}
      data-testid="mobile-nav-fab"
      className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 grid size-12 place-items-center rounded-full bg-[var(--ink)] text-[var(--paper)] shadow-lg md:hidden"
    >
      <Plus className="size-5" strokeWidth={1.8} aria-hidden="true" />
    </Link>
  );
}

/** The fifth slot: opens the "More" sheet with every remaining menu item. */
function MobileNavMoreButton({
  isActive: active,
  isOpen,
  onOpen,
}: {
  isActive: boolean;
  isOpen: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations('Sidebar');
  return (
    <Button
      type="button"
      variant="ghost"
      data-testid="mobile-nav-more"
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      onClick={onOpen}
      className={cn(
        slotClass,
        'h-auto gap-0.5 rounded-none border-0 px-0 text-[11px] font-normal hover:bg-transparent',
        active ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-4)]'
      )}
    >
      {active && <GoldMark />}
      <MoreHorizontal className="size-5" strokeWidth={1.6} aria-hidden="true" />
      <span>{t('moreLabel')}</span>
    </Button>
  );
}

/** Design v2 1l: phone bottom bar (4 role items + More) and the floating primary action. */
export function MobileNav({ roles, email, fullName, roleLabel, canCreateLesson }: MobileNavProps) {
  const t = useTranslations('Sidebar');
  const pathname = usePathname();
  const [isMoreOpenState, setIsMoreOpen] = useState(false);
  // The bar is md:hidden; a sheet left open while the window grows would
  // cover the desktop page with nothing to close it from (#3755).
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const isMoreOpen = isMoreOpenState && !isDesktop;
  const { primary, more, allPaths } = useMemo(() => getMobileNav(roles), [roles]);
  const isMoreActive =
    isMoreOpen ||
    more.some((g) => g.items.some((item) => isActive(pathname, item.path, false, allPaths)));

  if (hidesMobileNav(pathname)) return null;

  return (
    <>
      {canCreateLesson && showsPrimaryAction(pathname) && <MobileNavFab />}
      <nav
        aria-label={t('mobileNavAriaLabel')}
        data-testid="mobile-nav"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[var(--rule)] bg-[var(--paper)] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {primary.map((item) => (
          <MobileNavItem
            key={item.id}
            item={item}
            isActive={isActive(pathname, item.path, item.id === 'home', allPaths)}
          />
        ))}
        <MobileNavMoreButton
          isActive={isMoreActive}
          isOpen={isMoreOpen}
          onOpen={() => setIsMoreOpen(true)}
        />
      </nav>
      <MobileNavMore
        isOpen={isMoreOpen}
        onOpenChange={setIsMoreOpen}
        groups={more}
        allPaths={allPaths}
        email={email}
        fullName={fullName}
        roleLabel={roleLabel}
      />
      {/* Reserves the bar's height (64px + safe area) so content is not covered. */}
      <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] md:hidden" />
    </>
  );
}
