'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ADMIN_BAR_ITEMS,
  activeAdminBarKey,
  isAdminBarHidden,
} from '@/components/admin/admin-bar/admin-bar.constants';

/**
 * Shared "Administracja" bar (design v2, "Narzędzia admina"): pills from md up,
 * a shadcn Select below. The active page carries `aria-current="page"`.
 */
export function AdminBar() {
  const t = useTranslations('AdminBar');
  const pathname = usePathname();
  const router = useRouter();

  if (isAdminBarHidden(pathname)) return null;
  const active = activeAdminBarKey(pathname);
  const activeHref = ADMIN_BAR_ITEMS.find((i) => i.key === active)?.href ?? '';

  return (
    <nav aria-label={t('label')} className="px-4 pt-4">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-3)]">
        {t('eyebrow')}
      </div>
      <ul className="m-0 hidden list-none gap-0.5 rounded-[9px] bg-muted p-[3px] md:inline-flex">
        {ADMIN_BAR_ITEMS.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={active === item.key ? 'page' : undefined}
              className={cn(
                'flex min-h-[30px] items-center rounded-[7px] px-3 text-[12.5px] font-medium text-[var(--ink-3)] hover:text-[var(--ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]',
                active === item.key &&
                  'bg-[var(--card)] text-[var(--ink)] shadow-sm dark:shadow-none'
              )}
            >
              {t(`items.${item.key}`)}
            </Link>
          </li>
        ))}
      </ul>
      <div className="md:hidden">
        <Select value={activeHref || undefined} onValueChange={(href) => router.push(href)}>
          <SelectTrigger aria-label={t('label')} className="w-full">
            <SelectValue placeholder={t('choose')} />
          </SelectTrigger>
          <SelectContent>
            {ADMIN_BAR_ITEMS.map((item) => (
              <SelectItem key={item.key} value={item.href}>
                {t(`items.${item.key}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </nav>
  );
}
