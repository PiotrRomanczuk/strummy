'use client';

import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

/**
 * Shown on /dashboard after the proxy bounced the visitor from a page their
 * role may not open (`?error=forbidden`). Dismissing it also drops the query
 * parameter, so a reload does not bring it back.
 */
export const ForbiddenNotice = () => {
  const t = useTranslations('Dashboard');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isVisible, setIsVisible] = useState(true);

  if (!isVisible) return null;

  const dismiss = () => {
    setIsVisible(false);
    const rest = new URLSearchParams(searchParams.toString());
    rest.delete('error');
    const query = rest.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };

  return (
    <div
      role="alert"
      data-testid="forbidden-notice"
      className="mx-4 mt-4 flex items-start gap-2.5 rounded-[9px] border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3.5 py-2.5 text-[13px] leading-normal text-[var(--ink-2)] sm:mx-8"
    >
      <span className="flex-1">{t('forbiddenNotice')}</span>
      <button
        type="button"
        onClick={dismiss}
        className="whitespace-nowrap rounded px-1 text-[13px] font-medium text-[var(--gold-ink)] hover:underline max-md:min-h-11"
      >
        {t('forbiddenNoticeDismiss')}
      </button>
    </div>
  );
};
