import { AlertCircle } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatClock } from './service-status.helpers';

interface DebugErrorProps {
  kind: 'health' | 'ai';
  /** Time of the last good result, shown when an older one is still on screen. */
  lastCheckedAt: Date | null;
  onRetry: () => void;
}

/** Fetch failed; the previous result (if any) stays below with its time. */
export function DebugError({ kind, lastCheckedAt, onRetry }: DebugErrorProps) {
  const t = useTranslations('AdminDebug.errors');
  const locale = useLocale();
  const message = lastCheckedAt
    ? t(`${kind}Stale`, { time: formatClock(lastCheckedAt, locale) })
    : t(kind);

  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-lg border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_8%,var(--card))] px-3.5 py-2.5 text-sm"
    >
      <AlertCircle className="size-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
      <p className="min-w-0 flex-1">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        {t('retry')}
      </Button>
    </div>
  );
}

/** First fetch: placeholders in the shape of the service cards and sections. */
export function DebugSkeleton() {
  const t = useTranslations('AdminDebug');
  return (
    <div role="status" aria-busy="true" className="space-y-6">
      <span className="sr-only">{t('loading')}</span>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-[70px]" />
        ))}
      </div>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}
