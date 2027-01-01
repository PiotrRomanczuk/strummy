import { useLocale } from 'next-intl';
import { cn } from '@/lib/utils';
import { STATUS_DOT_CLASS, formatLatency, sortServicesByProblem } from './service-status.helpers';
import type { ServiceCheck } from '@/types/health';

/** Phone list (design 1b): one row per service, problems on top. */
export function ServicesListMobile({ services }: { services: ServiceCheck[] }) {
  const locale = useLocale();
  const sorted = sortServicesByProblem(services);

  return (
    <ul className="divide-y divide-[var(--rule)] rounded-xl border border-[var(--rule)] bg-card">
      {sorted.map((check) => (
        <li
          key={check.name}
          data-testid="service-row"
          data-status={check.status}
          className="flex items-start gap-3 px-3.5 py-3"
        >
          <span
            aria-hidden="true"
            className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', STATUS_DOT_CLASS[check.status])}
          />
          <div className="min-w-0 flex-1 text-sm">
            <p className={cn(check.status === 'unconfigured' && 'text-[var(--ink-3)]')}>
              {check.name}
            </p>
            {check.message && (
              <p className="break-words text-xs text-[var(--ink-3)]">{check.message}</p>
            )}
          </div>
          {check.latencyMs !== undefined && (
            <span className="shrink-0 font-[family-name:var(--mono)] text-xs text-[var(--ink-3)]">
              {formatLatency(check.latencyMs, locale)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
