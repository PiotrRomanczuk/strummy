'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

/**
 * The library's query failed (#2872): say so and offer a retry, instead of the "no exercises yet" state an empty
 * library shows. "Retry" re-renders the route on the server.
 */
export function ExerciseListLoadError() {
  const t = useTranslations('Exercises.loadError');
  const router = useRouter();

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-5 px-4 pb-16 pt-6 sm:px-6">
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-lg border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
      >
        <p className="m-0 text-[13px] font-semibold text-[var(--danger)]">{t('message')}</p>
        <Button variant="secondary" size="sm" onClick={() => router.refresh()}>
          {t('retry')}
        </Button>
      </div>
    </div>
  );
}
