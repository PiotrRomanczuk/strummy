import type { ServiceCheck, ServiceStatus } from '@/types/health';

/** Problems first on a phone: error, then degraded, then unconfigured, then healthy. */
const STATUS_RANK: Record<ServiceStatus, number> = {
  error: 0,
  degraded: 1,
  unconfigured: 2,
  healthy: 3,
};

export const STATUS_ORDER: ServiceStatus[] = ['error', 'degraded', 'unconfigured', 'healthy'];

/** Classes for a badge per status. Colours come from design tokens only. */
export const STATUS_BADGE_CLASS: Record<ServiceStatus, string> = {
  healthy:
    'border-[color-mix(in_srgb,var(--success)_25%,var(--card))] bg-[color-mix(in_srgb,var(--success)_12%,var(--card))] text-[var(--success)]',
  degraded: 'border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[var(--gold-2)]',
  error:
    'border-[color-mix(in_srgb,var(--danger)_25%,var(--card))] bg-[color-mix(in_srgb,var(--danger)_12%,var(--card))] text-[var(--danger)]',
  unconfigured: 'border-[var(--rule)] bg-[var(--ivory)] text-[var(--ink-3)]',
};

export const STATUS_DOT_CLASS: Record<ServiceStatus, string> = {
  healthy: 'bg-[var(--success)]',
  degraded: 'bg-[var(--gold)]',
  error: 'bg-[var(--danger)]',
  unconfigured: 'bg-[var(--ink-4)]',
};

/** Card frame: only the states that need attention get a coloured border. */
export const STATUS_FRAME_CLASS: Record<ServiceStatus, string> = {
  healthy: 'border-[var(--rule)]',
  degraded: 'border-[var(--gold)]',
  error: 'border-[var(--danger)]',
  unconfigured: 'border-[var(--rule)] bg-[var(--paper)]',
};

export function sortServicesByProblem(services: ServiceCheck[]): ServiceCheck[] {
  return [...services].sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status]);
}

export function countByStatus(services: ServiceCheck[]): Record<ServiceStatus, number> {
  const counts: Record<ServiceStatus, number> = {
    healthy: 0,
    degraded: 0,
    error: 0,
    unconfigured: 0,
  };
  for (const service of services) counts[service.status] += 1;
  return counts;
}

/** `42 ms` below a second, `1,8 s` above. */
export function formatLatency(latencyMs: number, locale: string): string {
  if (latencyMs < 1000) return `${Math.round(latencyMs)} ms`;
  const seconds = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(
    latencyMs / 1000
  );
  return `${seconds} s`;
}

export function formatClock(iso: string | Date, locale: string): string {
  return new Date(iso).toLocaleTimeString(locale);
}
