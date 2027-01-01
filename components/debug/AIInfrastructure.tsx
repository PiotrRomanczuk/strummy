import { useTranslations } from 'next-intl';
import type { AIDebugResponse } from '@/types/health';
import { AIGenerationsPanel } from './AIGenerationsPanel';
import { AIProviderPanel } from './AIProviderPanel';
import { AIQueuePanel } from './AIQueuePanel';
import { DebugSection } from './DebugSection';

export function AIInfrastructure({ ai }: { ai: AIDebugResponse }) {
  const t = useTranslations('AdminDebug.ai');
  return (
    <DebugSection title={t('title')}>
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <AIProviderPanel ai={ai} />
          <AIQueuePanel ai={ai} />
        </div>
        <AIGenerationsPanel ai={ai} />
      </div>
    </DebugSection>
  );
}
