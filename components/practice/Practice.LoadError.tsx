'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

/**
 * The practice history could not be read (#2897; design v2 3b): a red bar with
 * "Ponów" instead of the "no sessions yet" state an empty log shows. It sits in
 * the history slot, so the log form stays usable beside it. "Retry" re-renders
 * the route on the server.
 */
export function PracticeLoadError() {
  const t = useTranslations('Practice.loadError');
  const router = useRouter();

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[9px] border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-4 py-3 text-sm text-[var(--danger)]"
    >
      <p className="m-0 grow">{t('message')}</p>
      <Button variant="secondary" size="sm" onClick={() => router.refresh()}>
        {t('retry')}
      </Button>
    </div>
  );
}
