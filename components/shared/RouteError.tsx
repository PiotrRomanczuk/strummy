'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';

export const ROUTE_ERROR_PLACES = [
  'page',
  'admin',
  'ai',
  'assignments',
  'calendar',
  'dashboard',
  'fretboard',
  'lessons',
  'logs',
  'notifications',
  'practice',
  'profile',
  'repertoire',
  'settings',
  'skills',
  'songs',
  'theory',
  'users',
] as const;

export type RouteErrorPlace = (typeof ROUTE_ERROR_PLACES)[number];

export interface RouteErrorProps {
  error: Error & { digest?: string };
  /** Next.js 16 `retry` prop of error.tsx: re-fetches and re-renders the segment. */
  retry: () => void;
  /** Key of `RouteError.places.*` in messages: what failed to load. */
  place: RouteErrorPlace;
  /** Where "back" leads (defaults to the dashboard). */
  backHref?: string;
}

/**
 * The one look of a whole-page error state (design v2, "System komponentów" 1h).
 * Every `error.tsx` is a thin file that renders this and passes its props.
 * Colours come from the `.theme-strummy` tokens, so the dark theme follows.
 */
export function RouteError({ error, retry, place, backHref = '/dashboard' }: RouteErrorProps) {
  const t = useTranslations('RouteError');

  useEffect(() => {
    logger.error(`[${place} Error]`, error);
  }, [error, place]);

  return (
    <div className="flex min-h-[400px] items-center justify-center p-4" role="alert">
      <div className="flex w-full max-w-[520px] flex-col items-center gap-2.5 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-6 py-11 text-center">
        <div
          aria-hidden="true"
          className="mb-1 grid size-[52px] place-items-center rounded-full border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] font-[family-name:var(--serif)] text-[22px] text-[var(--danger)]"
        >
          !
        </div>
        <h2 className="m-0 font-[family-name:var(--serif)] text-[20px] font-normal text-[var(--ink)]">
          {t('title', { place: t(`places.${place}`) })}
        </h2>
        <p className="m-0 max-w-[380px] text-[13.5px] text-[var(--ink-3)]">
          {t('hint')}
          {error.digest && (
            <>
              {' '}
              {t('codeHint')}{' '}
              <span className="font-[family-name:var(--mono)] text-[var(--ink-2)]">
                {error.digest}
              </span>
            </>
          )}
        </p>
        {process.env.NODE_ENV === 'development' && (
          <p className="m-0 max-w-full break-words rounded-md bg-muted p-2 font-mono text-xs text-muted-foreground">
            {error.message}
          </p>
        )}
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button onClick={() => retry()}>{t('retry')}</Button>
          <Button variant="outline" asChild>
            <Link href={backHref}>{t('back')}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
