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
import { ListPageHeader } from '@/components/shared/ListPageHeader';

export function DebugDashboardClient() {
  const t = useTranslations('AdminDebug');
  const locale = useLocale();
  const { health, ai, isLoading, hasLoadedOnce, refresh } = useDebugData();
  const subtitle = `${t('subtitle')}${
    health.checkedAt ? ` ${t('checkedAt', { time: formatClock(health.checkedAt, locale) })}` : ''
  }`;

  return (
    <div className="container mx-auto space-y-6 px-4 py-6 md:py-8">
      <ListPageHeader
        title={t('title')}
        subtitle={subtitle}
        extraActions={<DebugRefreshButton onRefresh={refresh} isLoading={isLoading} />}
      />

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
