import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';

/**
 * "Unclaimed" badge for shadow Profiles (is_shadow = true) — surfaced in the
 * users list and detail per spec 04.
 */
export const ShadowBadge = async ({ className }: { className?: string } = {}) => {
  const t = await getTranslations('Users');

  return (
    <span
      className={cn(
        'inline-flex items-center rounded bg-[var(--gold-tint)] px-2 py-0.5 font-[family-name:var(--mono)] text-[11px] font-medium uppercase tracking-[.1em] whitespace-nowrap text-[var(--ink-2)]',
        className
      )}
    >
      {t('shadowBadgeLabel')}
    </span>
  );
};
