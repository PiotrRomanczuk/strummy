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
        className="flex flex-col items-start gap-3 rounded-[14px] border border-[var(--danger)] bg-[var(--card)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
      >
        <p className="m-0 text-[13.5px] text-[var(--ink)]">{t('message')}</p>
        <Button variant="outline" size="sm" onClick={() => router.refresh()}>
          {t('retry')}
        </Button>
      </div>
    </div>
  );
}
