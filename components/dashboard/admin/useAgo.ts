'use client';

import { useFormatter, useTranslations } from 'next-intl';

/** "12 min ago" for an ISO time, in the active locale, measured against the server's `now`. */
export const useAgo = (now: Date) => {
  const t = useTranslations('AdminDashboard');
  const format = useFormatter();
  return (iso: string): string => {
    const at = new Date(iso);
    if (now.getTime() - at.getTime() < 60_000) return t('justNow');
    return format.relativeTime(at, { now, style: 'short' });
  };
};
