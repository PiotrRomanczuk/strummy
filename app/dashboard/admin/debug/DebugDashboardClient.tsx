'use client';

import { useLocale, useTranslations } from 'next-intl';
import {
  AIInfrastructure,
  CronStatusPanel,
  DebugError,
  DebugRefreshButton,
  DebugSkeleton,
  ServicesGrid,
  useDebugData,
} from '@/components/debug';
import { formatClock } from '@/components/debug/service-status.helpers';

export function DebugDashboardClient() {
  const t = useTranslations('AdminDebug');
  const locale = useLocale();
  const { health, ai, isLoading, hasLoadedOnce, refresh } = useDebugData();

  return (
    <div className="container mx-auto space-y-6 px-4 py-6 md:py-8">
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
        <div>
          <h1 className="font-[family-name:var(--serif)] text-2xl font-normal tracking-tight md:text-3xl">
            {t('title')}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-3)]">
            {t('subtitle')}
            {health.checkedAt &&
              ` ${t('checkedAt', { time: formatClock(health.checkedAt, locale) })}`}
          </p>
        </div>
        <DebugRefreshButton onRefresh={refresh} isLoading={isLoading} />
      </header>

      {!hasLoadedOnce && <DebugSkeleton />}

      {health.hasError && (
        <DebugError kind="health" lastCheckedAt={health.checkedAt} onRetry={refresh} />
      )}
      {health.data && <ServicesGrid health={health.data} />}
      {health.data && <CronStatusPanel crons={health.data.crons} />}

      {ai.hasError && <DebugError kind="ai" lastCheckedAt={ai.checkedAt} onRetry={refresh} />}
      {ai.data && <AIInfrastructure ai={ai.data} />}
    </div>
  );
}
