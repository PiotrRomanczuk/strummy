'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

/**
 * The practice history could not be read (#2897): say so and offer a retry, instead of the "no sessions yet" state
 * an empty log shows. "Retry" re-renders the route on the server.
 */
export function PracticeLoadError() {
  const t = useTranslations('Practice.loadError');
  const router = useRouter();

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-lg border border-destructive/50 bg-card p-4 text-card-foreground sm:flex-row sm:items-center sm:justify-between dark:border-destructive/60"
    >
      <p className="m-0 text-sm">{t('message')}</p>
      <Button variant="outline" size="sm" onClick={() => router.refresh()}>
        {t('retry')}
      </Button>
    </div>
  );
}
