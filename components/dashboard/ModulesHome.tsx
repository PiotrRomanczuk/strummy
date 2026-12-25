import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { getMenuGroups } from '@/components/navigation/menu.constants';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';

interface ModulesHomeProps {
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  isParent: boolean;
}

/**
 * Dashboard home while only selected modules are on (lib/config/modules.ts).
 * The role dashboards read lessons, songs, assignments and billing at once, so
 * they return when every module is on.
 */
export async function ModulesHome(roles: ModulesHomeProps) {
  const t = await getTranslations('ModulesHome');
  const tNav = await getTranslations('Nav');
  const items = getMenuGroups(roles).flatMap((group) => group.items);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-6" data-testid="modules-home">
      <ListPageHeader title={t('title')} subtitle={items.length > 0 ? t('subtitle') : t('empty')} />
      {items.length > 0 && (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.id}>
              <Button asChild variant="outline" className="h-14 w-full justify-start gap-3">
                <Link href={item.path}>
                  <item.icon className="size-5" strokeWidth={1.6} aria-hidden="true" />
                  {tNav(item.id)}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
