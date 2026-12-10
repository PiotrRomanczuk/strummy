import { useTranslations } from 'next-intl';
import type { AIDebugResponse } from '@/types/health';
import { Eyebrow, PanelCard, StatTile } from './DebugPanelPrimitives';

interface AIProviderPanelProps {
  ai: AIDebugResponse;
}

export function AIProviderPanel({ ai }: AIProviderPanelProps) {
  const t = useTranslations('AdminDebug.ai');
  const { providerFactory, streamingAnalytics, agents } = ai;
  const { aggregate } = streamingAnalytics;

  return (
    <PanelCard>
      <Eyebrow>{t('provider.title')}</Eyebrow>
      <dl className="mt-2 space-y-1.5 text-sm">
        <Row label={t('provider.configured')} value={providerFactory.configuredProvider} />
        <Row label={t('provider.fallback')} value={providerFactory.fallbackOrder.join(' → ')} />
        <Row label={t('provider.agents')} value={String(agents.length)} />
      </dl>
      <hr className="my-3 border-[var(--rule)]" />
      <Eyebrow>{t('streaming.title')}</Eyebrow>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label={t('streaming.active')} value={String(streamingAnalytics.activeSessions)} />
        <StatTile label={t('streaming.total')} value={String(aggregate.totalSessions)} />
        <StatTile label={t('streaming.ttft')} value={`${aggregate.averageTTFT} ms`} />
        <StatTile label={t('streaming.errors')} value={String(aggregate.errorSessions)} />
      </div>
    </PanelCard>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-[var(--ink-3)]">{label}</dt>
      <dd className="break-words text-right font-[family-name:var(--mono)]">{value}</dd>
    </div>
  );
}
