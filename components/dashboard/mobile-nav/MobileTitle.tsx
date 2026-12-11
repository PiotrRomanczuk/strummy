'use client';

import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { RoleFlags } from '../sidebar/sidebar.helpers';
import { getPageTitleId } from './mobile-nav.helpers';

/**
 * Design v2 1l: the phone top bar names the screen instead of the brand.
 * A paragraph, not a heading: the page keeps its own h1, and specs that take
 * the first heading or a `*title*` test id must not land on this bar.
 */
export function MobileTitle({ roles }: { roles: RoleFlags }) {
  const pathname = usePathname();
  const tNav = useTranslations('Nav');
  const id = getPageTitleId(pathname, roles);

  return (
    <p
      data-testid="mobile-screen-name"
      className="min-w-0 truncate font-[family-name:var(--serif)] text-[17px] font-semibold md:hidden"
    >
      {id ? tNav(id) : 'Strummy'}
    </p>
  );
}
