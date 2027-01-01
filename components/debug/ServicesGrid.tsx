import { useTranslations } from 'next-intl';
import { ServiceCard } from './ServiceCard';
import { ServiceStatusBadge } from './ServiceStatusBadge';
import { ServicesListMobile } from './ServicesGrid.Mobile';
import { useServiceSummary } from './useServiceSummary';
import { countByStatus } from './service-status.helpers';
import type { HealthResponse } from '@/types/health';

interface ServicesGridProps {
  health: HealthResponse;
}

export function ServicesGrid({ health }: ServicesGridProps) {
  const t = useTranslations('AdminDebug.services');
  const services = Object.values(health.services);
  const counts = countByStatus(services);
  const problemsText = useServiceSummary(counts, false);
  const fullText = useServiceSummary(counts, true);

  return (
    <section aria-labelledby="debug-services" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="debug-services" className="text-lg font-semibold">
          {t('title')}
        </h2>
        <ServiceStatusBadge
          status={health.overall}
          label={problemsText}
          className="max-md:hidden"
        />
      </div>
      <div
        role="status"
        className="rounded-lg border border-[var(--rule)] bg-[var(--gold-tint)] px-3.5 py-2.5 text-sm md:hidden"
      >
        {fullText}
      </div>
      <div className="hidden gap-3 md:grid md:grid-cols-2 xl:grid-cols-4">
        {services.map((check) => (
          <ServiceCard key={check.name} check={check} />
        ))}
      </div>
      <div className="md:hidden">
        <ServicesListMobile services={services} />
      </div>
    </section>
  );
}
